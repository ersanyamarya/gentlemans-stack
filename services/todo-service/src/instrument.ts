// Second esbuild entry (`dist/instrument.js`): loaded with `node --require ./instrument.js main.js`, before any app code.
import { runInstrumentation } from "@gentlemans-stack/observability/instrument";

runInstrumentation({ serviceName: "todo-service" });
