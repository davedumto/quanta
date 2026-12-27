import { driver } from "driver.js";
import "driver.js/dist/driver.css";

export const TOUR_KEY = "quanta-demo-tour:v1";

/** Six short stops over the wizard. Targets are `data-tour` attributes. */
export function startTour() {
  const d = driver({
    showProgress: true,
    popoverClass: "qv-tour",
    nextBtnText: "Next",
    prevBtnText: "Back",
    doneBtnText: "Done",
    allowClose: true,
    onDestroyed: () => {
      try {
        localStorage.setItem(TOUR_KEY, "done");
      } catch {}
    },
    steps: [
      { element: '[data-tour="steps"]', popover: { title: "Seven steps", description: "One story, start to finish. Click a bar to jump." } },
      { element: '[data-tour="card"]', popover: { title: "What happens", description: "Each step shows one thing the vault does." } },
      { element: '[data-tour="action"]', popover: { title: "Try it", description: "Press this to see the outcome." } },
      { element: '[data-tour="result"]', popover: { title: "The outcome", description: "Worked, blocked or cancelled shows up here." } },
      { element: '[data-tour="details"]', popover: { title: "For the curious", description: "Open this for the transaction and contract." } },
      { element: '[data-tour="nav"]', popover: { title: "Move on", description: "Back and Next step through the story." } },
    ],
  });
  d.drive();
  return d;
}

export function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === "done";
  } catch {
    return true;
  }
}
