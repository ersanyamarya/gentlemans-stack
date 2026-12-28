//! The harness for `capture.yaml`: protocol version 1 of `@gentlemans-stack/capture`. It draws the
//! window offscreen and runs the steps of each screen and journey. A journey is filmed as numbered
//! frames on virtual time. Nothing here knows this app: that is `demo`.

use std::any::Any;
use std::panic::{AssertUnwindSafe, catch_unwind};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use gpui_kit::test::TestWindowExt;
use gpui_kit::{
    AnyWindowHandle, App, Bounds, ElementId, HeadlessAppContext, InputEvent, Pixels, Point,
    ScrollDelta, ScrollEvent, SharedString, Window, point, px,
};
use serde_json::{Value, json};

/// What the app under capture has to say for itself.
pub trait Demo {
    /// Opens the window with made-up data kept under `state`. The returned value lives as long.
    fn start(
        &self,
        cx: &mut HeadlessAppContext,
        state: &Path,
        size: (f32, f32),
    ) -> Result<(AnyWindowHandle, Box<dyn Any>), String>;
    /// The keys that show a page, or `None` for a page it doesn't have.
    fn keys(&self, page: &str) -> Option<&'static [&'static str]>;
    /// Switches the app to its dark theme, after `start` and for a dark job only. Returns false,
    /// the default, when the app has no dark theme.
    fn set_dark(&self, _cx: &mut HeadlessAppContext) -> bool {
        false
    }
}

/// How far virtual time moves between two looks.
const TICK: u64 = 100;
/// Frames per second of a journey (`film.fps` of the specification).
const FPS: u64 = 30;
const FRAME: Duration = Duration::from_nanos(1_000_000_000 / FPS);
/// How long a scroll takes in a journey, and one typed character.
const SCROLL_MS: u64 = 500;
const KEY_MS: u64 = 60;
/// How many frames show where a tap landed, and how wide the mark is in logical pixels.
const PRESS_FRAMES: u32 = 6;
const PRESS_RADIUS: f32 = 18.;
const STEPS: [&str; 8] = [
    "open", "tap", "type", "press", "scroll", "wait", "waitFor", "do",
];

/// The keys of the specification that GPUI knows, with any modifiers in front.
fn is_key(key: &str) -> bool {
    let mut rest = key;
    while let Some(next) = ["cmd-", "ctrl-", "alt-", "shift-"]
        .iter()
        .find_map(|modifier| rest.strip_prefix(modifier))
    {
        rest = next;
    }
    rest.chars().count() == 1
        || [
            "backspace",
            "delete",
            "down",
            "end",
            "enter",
            "escape",
            "f1",
            "f10",
            "f11",
            "f12",
            "f2",
            "f3",
            "f4",
            "f5",
            "f6",
            "f7",
            "f8",
            "f9",
            "home",
            "left",
            "pagedown",
            "pageup",
            "right",
            "space",
            "tab",
            "up",
        ]
        .contains(&rest)
}

struct Failure {
    code: &'static str,
    message: String,
    step: Option<i64>,
}

fn fail(code: &'static str, message: impl Into<String>) -> Failure {
    Failure {
        code,
        message: message.into(),
        step: None,
    }
}

/// The frames of the journey being filmed.
struct Film {
    dir: PathBuf,
    scale: f32,
    /// Virtual time since the journey started.
    ms: u64,
    frames: u64,
    /// The last tap, and how many more frames show it.
    press: Option<(Point<Pixels>, u32)>,
}

/// Darkens a disc around a tap, so that a viewer sees where the app was pressed.
fn mark(picture: &mut image::RgbaImage, at: (f32, f32), radius: f32) {
    let (width, height) = picture.dimensions();
    let left = (at.0 - radius).max(0.) as u32;
    let top = (at.1 - radius).max(0.) as u32;
    for y in top..height.min((at.1 + radius) as u32 + 1) {
        for x in left..width.min((at.0 + radius) as u32 + 1) {
            if (x as f32 - at.0).hypot(y as f32 - at.1) <= radius {
                let pixel = picture.get_pixel_mut(x, y);
                for channel in &mut pixel.0[..3] {
                    *channel = (f32::from(*channel) * 0.65) as u8;
                }
            }
        }
    }
}

struct Page<'a> {
    cx: HeadlessAppContext,
    window: AnyWindowHandle,
    demo: &'a dyn Demo,
    timeout: u64,
    film: Option<Film>,
    _keep: Box<dyn Any>,
}

impl Page<'_> {
    fn with<R>(&mut self, f: impl FnOnce(&mut Window, &mut App) -> R) -> Result<R, Failure> {
        self.cx
            .update_window(self.window, |_, window, cx| f(window, cx))
            .map_err(|error| fail("step-failed", error.to_string()))
    }

    /// Finishes the background work and draws.
    fn settle(&mut self) -> Result<(), Failure> {
        self.cx.run_until_parked();
        self.with(|window, cx| window.render_frame(cx))?;
        self.cx.run_until_parked();
        self.with(|window, cx| window.render_frame(cx))
    }

    fn pass(&mut self, ms: u64) -> Result<(), Failure> {
        for _ in 0..ms / TICK {
            self.cx.advance_clock(Duration::from_millis(TICK));
            self.cx.run_until_parked();
        }
        self.cx.advance_clock(Duration::from_millis(ms % TICK));
        self.settle()
    }

    /// Lets `ms` of the journey go by, saving a frame every thirtieth of a second.
    fn roll(&mut self, ms: u64) -> Result<(), Failure> {
        let Some(film) = self.film.as_mut() else {
            return Ok(());
        };
        film.ms += ms;
        // Rounded, as the tool counts them.
        let due = (film.ms * FPS + 500) / 1000;
        while self.film.as_ref().is_some_and(|film| film.frames < due) {
            let mut picture = self.image()?;
            if let Some(film) = self.film.as_mut() {
                if let Some((at, left)) = film.press {
                    let centre = (f32::from(at.x) * film.scale, f32::from(at.y) * film.scale);
                    mark(&mut picture, centre, PRESS_RADIUS * film.scale);
                    film.press = (left > 1).then(|| (at, left - 1));
                }
                picture
                    .save(film.dir.join(format!("{:06}.png", film.frames)))
                    .map_err(|error| fail("shot-failed", error.to_string()))?;
                film.frames += 1;
            }
            self.cx.advance_clock(FRAME);
            self.settle()?;
        }
        Ok(())
    }

    fn press(&mut self, key: &str) -> Result<(), Failure> {
        let key = match key.strip_suffix("minus") {
            Some(modifiers) => format!("{modifiers}-"),
            None => key.to_owned(),
        };
        if !is_key(&key) {
            return Err(fail("unsupported-step", format!("unknown key \"{key}\"")));
        }
        self.with(|window, cx| window.press(&key, cx))?;
        self.settle()
    }

    fn open(&mut self, page: &str) -> Result<(), Failure> {
        let keys = self
            .demo
            .keys(page)
            .ok_or_else(|| fail("unknown-open", format!("cannot open \"{page}\"")))?;
        for key in keys {
            self.press(key)?;
        }
        Ok(())
    }

    /// Where a target is now: all visible elements with its ID, a numbered ID included.
    fn matches(&mut self, id: &str) -> Result<Vec<Bounds<Pixels>>, Failure> {
        let id = SharedString::from(id.trim().to_owned());
        self.with(|window, _| {
            let mut found = window.find_all(ElementId::Name(id.clone()));
            if found.is_empty() {
                found = (0..1000)
                    .flat_map(|n| window.find_all(ElementId::NamedInteger(id.clone(), n)))
                    .collect();
            }
            found
                .iter()
                .filter(|element| element.visible())
                .map(|element| element.bounds())
                .collect()
        })
    }

    /// Waits for a target and returns its centre.
    fn find(&mut self, target: &Value, timeout: u64) -> Result<Point<Pixels>, Failure> {
        let id = target["id"]
            .as_str()
            .ok_or_else(|| fail("unsupported-step", "this harness finds by id only"))?;
        let nth = target["nth"].as_u64().map(|nth| nth as usize);
        let mut waited = 0;
        loop {
            let found = self.matches(id)?;
            match nth {
                Some(nth) if nth < found.len() => return Ok(found[nth].center()),
                None if found.len() == 1 => return Ok(found[0].center()),
                None if found.len() > 1 => {
                    let count = found.len();
                    return Err(fail(
                        "target-ambiguous",
                        format!("{count} elements have id \"{id}\"; add nth"),
                    ));
                }
                _ if waited >= timeout => {
                    let count = found.len();
                    return Err(fail(
                        "target-not-found",
                        match nth {
                            Some(nth) if count > 0 => format!(
                                "only {count} elements have id \"{id}\", so nth {nth} does not exist"
                            ),
                            _ => format!("no element with id \"{id}\" within {timeout} ms"),
                        },
                    ));
                }
                _ => {
                    self.pass(TICK)?;
                    waited += TICK;
                }
            }
        }
    }

    fn click(&mut self, at: Point<Pixels>) -> Result<(), Failure> {
        self.with(|window, cx| window.drag(at, at, cx))?;
        if let Some(film) = self.film.as_mut() {
            film.press = Some((at, PRESS_FRAMES));
        }
        self.settle()
    }

    fn image(&mut self) -> Result<image::RgbaImage, Failure> {
        self.cx
            .capture_screenshot(self.window)
            .map_err(|error| fail("shot-failed", error.to_string()))
    }

    /// Turns the wheel at a point, and reports whether the picture changed.
    fn wheel(&mut self, at: Point<Pixels>, by: f32) -> Result<bool, Failure> {
        // The pointer arrives first: what it lights up is not movement.
        self.turn(at, 0.)?;
        let before = self.image()?;
        self.turn(at, by)?;
        Ok(before != self.image()?)
    }

    fn turn(&mut self, at: Point<Pixels>, by: f32) -> Result<(), Failure> {
        self.with(|window, cx| {
            let event = ScrollEvent {
                position: at,
                delta: ScrollDelta::Pixels(point(px(0.), px(-by))),
                modifiers: window.modifiers(),
                ..Default::default()
            };
            window.dispatch_event(event.to_platform_input(), cx);
        })?;
        self.settle()
    }

    /// A scroll a viewer can follow: it speeds up, then slows down.
    fn glide(&mut self, at: Point<Pixels>, by: f32) -> Result<(), Failure> {
        let steps = SCROLL_MS * FPS / 1000;
        let eased = |step: u64| {
            let part = step as f32 / steps as f32;
            by * part * part * (3. - 2. * part)
        };
        self.turn(at, 0.)?;
        let before = self.image()?;
        for step in 1..=steps {
            self.turn(at, eased(step) - eased(step - 1))?;
            // The parts of 500 ms add up to 500 ms exactly.
            self.roll(step * SCROLL_MS / steps - (step - 1) * SCROLL_MS / steps)?;
        }
        match before != self.image()? {
            true => Ok(()),
            false => Err(fail("step-failed", "scroll did not move")),
        }
    }

    fn scroll(&mut self, value: &Value) -> Result<(), Failure> {
        let size = self.with(|window, _| window.viewport_size())?;
        let at = match value.get("in") {
            Some(target) => self.find(target, self.timeout)?,
            None => point(size.width / 2., size.height / 2.),
        };
        if let Some(by) = value["by"].as_f64() {
            if self.film.is_some() {
                return self.glide(at, by as f32);
            }
            return match self.wheel(at, by as f32)? {
                true => Ok(()),
                false => Err(fail("step-failed", "scroll did not move")),
            };
        }
        if self.film.is_some() {
            return Err(fail(
                "unsupported-step",
                "in a journey this harness scrolls with by only",
            ));
        }
        let id = value["to"]["id"]
            .as_str()
            .ok_or_else(|| fail("unsupported-step", "this harness finds by id only"))?;
        // Down to the end of the page, then up to its start.
        for by in [200., -200.] {
            loop {
                let found = self.matches(id)?;
                if found
                    .iter()
                    .any(|bounds| bounds.top() >= px(0.) && bounds.bottom() <= size.height)
                {
                    return Ok(());
                }
                if !self.wheel(at, by)? {
                    break;
                }
            }
        }
        Err(fail(
            "target-not-found",
            format!("no element with id \"{id}\" on the page"),
        ))
    }

    fn step(&mut self, step: &Value) -> Result<(), Failure> {
        let (word, value) = STEPS
            .iter()
            .find_map(|word| step.get(word).map(|value| (*word, value)))
            .ok_or_else(|| fail("unsupported-step", format!("unknown step {step}")))?;
        let text = value.as_str().unwrap_or_default();
        match word {
            "open" => self.open(text),
            "press" => self.press(text),
            "scroll" => self.scroll(value),
            "tap" => {
                let at = self.find(value, self.timeout)?;
                self.click(at)
            }
            "type" => {
                match value.get("into") {
                    Some(into) => {
                        let at = self.find(into, self.timeout)?;
                        self.click(at)?;
                        self.press("cmd-a")?;
                    }
                    None => {
                        if self.with(|window, cx| window.focused(cx).is_none())? {
                            return Err(fail("no-focus", "nothing is focused to type into"));
                        }
                    }
                }
                let typed = value["text"].as_str().unwrap_or_default().to_owned();
                if self.film.is_none() {
                    self.with(|window, cx| window.input(&typed, cx))?;
                    return self.settle();
                }
                for key in typed.chars() {
                    self.with(|window, cx| window.input(&key.to_string(), cx))?;
                    self.settle()?;
                    self.roll(KEY_MS)?;
                }
                Ok(())
            }
            "wait" if self.film.is_some() => self.roll(value.as_u64().unwrap_or_default()),
            "wait" => self.pass(value.as_u64().unwrap_or_default()),
            "waitFor" if self.film.is_some() => {
                let timeout = value["timeoutMs"].as_u64().unwrap_or(self.timeout);
                let id = value["id"]
                    .as_str()
                    .ok_or_else(|| fail("unsupported-step", "this harness finds by id only"))?;
                let mut waited = 0;
                while self.matches(id)?.is_empty() {
                    if waited >= timeout {
                        return Err(fail(
                            "target-not-found",
                            format!("no element with id \"{id}\" within {timeout} ms"),
                        ));
                    }
                    self.roll(TICK)?;
                    waited += TICK;
                }
                Ok(())
            }
            "waitFor" => {
                let timeout = value["timeoutMs"].as_u64().unwrap_or(self.timeout);
                self.find(value, timeout).map(|_| ())
            }
            _ => Err(fail(
                "unknown-action",
                format!("no function \"{text}\" in the harness; it has none"),
            )),
        }
    }
}

/// One screenshot or journey, in a window of its own, so that jobs don't depend on each other.
/// Returns the event that reports it.
fn shoot(demo: &dyn Demo, plan: &Value, job: &Value) -> Result<Value, Failure> {
    let journey = job["type"] == "journey";
    let size = &plan["device"]["size"];
    let size = (
        size[0].as_f64().unwrap_or_default() as f32,
        size[1].as_f64().unwrap_or_default() as f32,
    );
    let state = plan["stateDir"]
        .as_str()
        .ok_or_else(|| fail("bad-plan", "the plan has no stateDir"))?;
    let state = PathBuf::from(state).join(job["id"].as_str().unwrap_or_default());

    let mut cx = HeadlessAppContext::with_platform(
        Arc::new(gpui_platform_apple::AppleTextSystem::new()),
        Arc::new(gpui_kit::assets::Assets),
        gpui_kit::platform::current_headless_renderer,
    );
    let (window, keep) = demo
        .start(&mut cx, &state, size)
        .map_err(|error| fail("not-ready", error))?;
    if job["theme"] == "dark" && !demo.set_dark(&mut cx) {
        return Err(fail("theme-failed", "the app has no dark theme"));
    }
    let scale = plan["device"]["scale"].as_f64().unwrap_or(2.) as f32;
    cx.simulate_window_scale_factor_change(window, scale);
    let mut page = Page {
        cx,
        window,
        demo,
        timeout: plan["timeouts"]["step"].as_u64().unwrap_or(10_000),
        film: None,
        _keep: keep,
    };
    page.settle()?;

    let at = |step: i64| {
        move |mut failure: Failure| {
            failure.step = Some(step);
            failure
        }
    };
    page.open(job["open"].as_str().unwrap_or_default())
        .map_err(at(-1))?;
    page.pass(job["settleMs"].as_u64().unwrap_or_default())?;
    if journey {
        let dir = job["framesDir"]
            .as_str()
            .ok_or_else(|| fail("bad-plan", "the journey has no framesDir"))?;
        std::fs::create_dir_all(dir).map_err(|error| fail("shot-failed", error.to_string()))?;
        page.film = Some(Film {
            dir: PathBuf::from(dir),
            scale,
            ms: 0,
            frames: 0,
            press: None,
        });
        say(plan, json!({ "job": job["id"], "type": "journey-start" }));
    }
    for (index, step) in job["steps"].as_array().into_iter().flatten().enumerate() {
        page.step(step).map_err(at(index as i64))?;
    }
    if let Some(film) = &page.film {
        return Ok(json!({ "frames": film.frames, "job": job["id"], "type": "journey-end" }));
    }
    page.pass(job["waitMs"].as_u64().unwrap_or_default())?;

    let out = plan["outDir"]
        .as_str()
        .ok_or_else(|| fail("bad-plan", "the plan has no outDir"))?;
    let file = Path::new(out).join(job["file"].as_str().unwrap_or_default());
    let shot = page.image()?;
    file.parent()
        .map_or(Ok(()), std::fs::create_dir_all)
        .map_err(|error| fail("shot-failed", error.to_string()))?;
    shot.save(&file)
        .map_err(|error| fail("shot-failed", error.to_string()))?;
    Ok(json!({ "job": job["id"], "type": "shot" }))
}

fn say(plan: &Value, mut event: Value) {
    event["run"] = plan["run"].clone();
    println!("CAPTURE {event}");
}

/// Runs every job of the plan in order, and stops at the first failure.
fn run(demo: &dyn Demo, plan: &Value) {
    let error = |plan: &Value, job: &Value, failure: Failure| {
        let message: String = failure.message.chars().take(400).collect();
        let mut event = json!({ "code": failure.code, "message": message, "type": "error" });
        if !job.is_null() {
            event["job"] = job["id"].clone();
        }
        if let Some(step) = failure.step {
            event["step"] = step.into();
        }
        say(plan, event);
    };
    if plan["protocol"] != 1 {
        return error(plan, &Value::Null, fail("bad-plan", "unknown protocol"));
    }
    if std::env::var("DEMO").as_deref() != Ok("true") {
        return error(plan, &Value::Null, fail("not-demo", "DEMO is not \"true\""));
    }
    let jobs = plan["jobs"].as_array().map_or(&[][..], Vec::as_slice);
    for job in jobs {
        let done =
            catch_unwind(AssertUnwindSafe(|| shoot(demo, plan, job))).unwrap_or_else(|panic| {
                let message = panic
                    .downcast_ref::<String>()
                    .map(String::as_str)
                    .or_else(|| panic.downcast_ref::<&str>().copied())
                    .unwrap_or("the app panicked");
                Err(fail("exception", message))
            });
        match done {
            Ok(event) => say(plan, event),
            Err(failure) => return error(plan, job, failure),
        }
    }
    say(plan, json!({ "jobs": jobs.len(), "type": "done" }));
}

/// `stack-capture run` starts this. Without a plan it does nothing.
#[test]
#[ignore = "run by stack-capture, see capture.yaml"]
fn capture_harness() {
    let Ok(file) = std::env::var("CAPTURE_PLAN_FILE") else {
        return;
    };
    let text = std::fs::read_to_string(file).unwrap();
    let plan: Value = serde_json::from_str(&text).unwrap();
    run(&crate::demo::App, &plan);
}
