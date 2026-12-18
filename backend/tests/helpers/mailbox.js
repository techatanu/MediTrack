// Emails "sent" during a test. setup-env.js replaces fetch, so nothing leaves the machine.
export const sentEmails = () => globalThis.sentEmails;

// Some emails go out after the response, so wait for the expected number to arrive.
export const waitForEmails = async (count) => {
  for (let i = 0; i < 100 && sentEmails().length < count; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  return sentEmails();
};

// Long enough for an email that should NOT be sent to have shown up.
export const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

export const tokenIn = (email) => /#token=([\w-]+)/.exec(email.textContent)[1];
