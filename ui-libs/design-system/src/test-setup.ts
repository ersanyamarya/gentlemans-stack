// jsdom polyfills for Radix and cmdk. Add one only when a failing test names it.
class ResizeObserverStub {
	disconnect() {
		// jsdom has no layout, so there is nothing to observe.
	}
	observe() {
		// jsdom has no layout, so there is nothing to observe.
	}
	unobserve() {
		// jsdom has no layout, so there is nothing to observe.
	}
}

globalThis.ResizeObserver ??= ResizeObserverStub;

Element.prototype.scrollIntoView ??= () => undefined;
