export interface Question {
  title: string;
  text?: string;
  /** Label of the button that goes ahead. */
  confirm: string;
}

/** Asks questions inside the app instead of using browser popups. */
class Dialog {
  question = $state.raw<Question>();
  #resolve: (confirmed: boolean) => void = () => {};

  /** Shows the question and resolves to true if the user goes ahead. */
  confirm(question: Question): Promise<boolean> {
    this.#resolve(false); // A newer question replaces an open one.
    this.question = question;
    return new Promise((resolve) => (this.#resolve = resolve));
  }

  answer(confirmed: boolean) {
    this.question = undefined;
    this.#resolve(confirmed);
  }
}

export const dialog = new Dialog();
