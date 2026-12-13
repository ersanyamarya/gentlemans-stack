// jsdom polyfills for Radix and cmdk. Add one only when a failing test names it.
// jsdom has no layout, so the stub only keeps track of what is observed and never calls back.
class ResizeObserverStub {
	private readonly targets = new Set<Element>();

	disconnect() {
		this.targets.clear();
	}

	observe(target: Element) {
		this.targets.add(target);
	}

	unobserve(target: Element) {
		this.targets.delete(target);
	}
}

globalThis.ResizeObserver ??= ResizeObserverStub;

Element.prototype.scrollIntoView ??= () => undefined;
