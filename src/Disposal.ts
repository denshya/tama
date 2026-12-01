import { Subscription } from "./Observable"

/**
 * Owns a set of cleanup effects and runs them all when aborted.
 *
 * A disposal is an `AbortSignal` factory: `add` ties an effect to the signal,
 * and aborting the signal (or `using` the disposal) runs every effect once.
 * Class components expose one as `this.disposal` — it is the owner for effects
 * whose lifetime matches the component: pass `this.disposal.signal` into
 * `subscribe`-style APIs and `add` everything else (timers, listeners).
 */
export class Disposal {
	#controller: AbortController | null = null
	#aborted = false

	/** Created on first access — a disposal nobody listens to never allocates a controller. */
	get signal(): AbortSignal {
		if (this.#controller === null) {
			this.#controller = new AbortController
			if (this.#aborted) this.#controller.abort()
		}
		return this.#controller.signal
	}

	/** Runs `effect` when this disposal aborts, or immediately if it already has. */
	add(effect: (() => void) | Subscription): void {
		const signal = this.signal

		if (typeof effect === "function") {
			if (signal.aborted) effect()
			else signal.addEventListener("abort", effect, { once: true })
			return
		}

		if (signal.aborted) effect.unsubscribe()
		else signal.addEventListener("abort", () => effect.unsubscribe(), { once: true })
	}

	/** Chains `other` to this disposal: aborting this aborts `other` too. */
	adopt(other: Disposal | Disposable): void {
		if (other instanceof Disposal) {
			this.add(() => other.abort())
			return
		}

		this.add(() => other[Symbol.dispose]())
	}

	/** @internal Aborts the signal if it was ever requested; otherwise only marks this disposal aborted. */
	abort(): void {
		if (this.#aborted) return
		this.#aborted = true
		this.#controller?.abort()
	}

	[Symbol.dispose](): void {
		this.abort()
	}
}
