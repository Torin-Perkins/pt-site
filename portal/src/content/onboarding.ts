/**
 * Onboarding documents: the welcome packet, the health screening and the
 * liability waiver. Edit the wording here.
 *
 * Changing the WAIVER wording? Bump WAIVER_VERSION (and the copy in
 * firebase/functions/src/config.ts). Every client is then asked to sign the
 * new version before they can book again. Each signature stores the exact
 * text that was signed, so old signatures stay valid records.
 */

export const COACH_NAME = "Torin Perkins";
export const BUSINESS = "Toro Fitness";
export const CONTACT_EMAIL = "torin@torofitness.fit";

export const PACKET_VERSION = "2026-12-27";
/** Keep in sync with WAIVER_VERSION in firebase/functions/src/config.ts. */
export const WAIVER_VERSION = "2026-12-27";

export interface DocSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  /** Shown in bold capitals, so the key terms are easy to see. */
  emphasis?: boolean;
}

// ------------------------------------------------------------------ welcome packet

export const PACKET: DocSection[] = [
  {
    heading: "Welcome to Toro Fitness",
    paragraphs: [
      `I'm glad you're here. Whether you're getting ready for a wedding, building muscle or losing weight for good, my job is to give you a plan that fits your life and to keep you accountable while you follow it. This packet explains how coaching works, what I need from you, and what you can expect from me.`,
      `– ${COACH_NAME}`,
    ],
  },
  {
    heading: "How coaching works",
    bullets: [
      "Everything lives in this portal: your workouts, your nutrition plan, your weekly check-ins, your sessions and your billing.",
      "Your training program is built from your questionnaire, your schedule and your equipment. It changes as you progress.",
      "Your nutrition plan is either macro targets (you choose the foods) or a meal plan by the gram. Some plans have different training-day and rest-day versions.",
      "Every week you send a check-in. I review it, reply with feedback and adjust your plan when needed.",
    ],
  },
  {
    heading: "Your first two weeks",
    bullets: [
      "Finish these onboarding steps: packet, health screening, waiver and coaching questionnaire.",
      "Send a baseline check-in with your weight, measurements and front, side and back photos. This is what we compare against later.",
      "Expect the first workouts to focus on technique and finding the right weights, not on wiping you out.",
      "After your first week or two we'll adjust volume, food and anything else that isn't fitting your life.",
    ],
  },
  {
    heading: "Weekly check-ins",
    paragraphs: ["Check-ins are the most important habit in this program. Send one every week on your check-in day, even when the week went badly. Those are the weeks I can help with most."],
    bullets: [
      "Weigh in first thing in the morning, after the bathroom and before food or water. The same scale, in the same place, every time.",
      "Measure at the same spots each time (waist at the belly button) with a soft tape snug against the skin.",
      "Photos: same spot, same lighting, fitted clothes, arms relaxed. Front, side and back.",
      "Be honest in the ratings. A 4 out of 10 for nutrition tells me more than a polite 8.",
    ],
  },
  {
    heading: "In-person sessions (Vancouver, WA)",
    bullets: [
      "Book sessions from the Schedule page. Each one-hour session uses one session credit from your package or membership.",
      "Cancel at least 24 hours ahead to get your credit back. Later cancellations and no-shows use the credit. The Schedule page always shows the current notice period.",
      "If I have to cancel, you always get your credit back.",
      "Arrive 5 minutes early, with water, a towel and closed-toe training shoes. Tell me before we start if anything hurts or you feel unwell.",
    ],
  },
  {
    heading: "Nutrition",
    bullets: [
      "Weigh food in grams with a cheap kitchen scale. It's the fastest way to learn portions.",
      "Unless the plan says raw, weigh meat, rice and potatoes cooked.",
      "Swaps are fine. Ask me if you're unsure, and log what you actually ate.",
      "My nutrition guidance is for healthy adults. It isn't medical nutrition therapy. If you have a medical condition, your doctor's advice comes first.",
    ],
  },
  {
    heading: "Communication",
    bullets: [
      "Put questions in your weekly check-in, or email " + CONTACT_EMAIL + ".",
      "I reply within 1–2 business days, usually sooner.",
      "For a medical emergency, call 911. Don't message me first.",
    ],
  },
  {
    heading: "Billing",
    bullets: [
      "Packages and memberships are paid securely through Stripe. I never see your full card number.",
      "Memberships renew automatically and add session credits each period. Manage your card and receipts from the Billing page.",
    ],
  },
  {
    heading: "Your privacy",
    bullets: [
      "Your progress photos, measurements and answers are visible only to you and your coach.",
      "I will never post your photos or results without your separate written permission.",
      `You can ask for your data to be deleted at any time by emailing ${CONTACT_EMAIL}. Signed waivers are kept as a legal record.`,
    ],
  },
  {
    heading: "What I ask of you",
    bullets: [
      "Be consistent: follow the plan as best you can and check in every week.",
      "Be honest about food, sleep, stress and missed sessions. There's no judgment here.",
      "Tell me straight away about pain, injuries, new medications or health changes.",
    ],
  },
];

// ------------------------------------------------------------------ health screening

export const HEALTH_QUESTIONS: { id: string; text: string }[] = [
  { id: "heart", text: "Has a doctor ever said you have a heart condition or high blood pressure?" },
  { id: "chestPain", text: "Do you get chest pain at rest, during daily activities, or when you exercise?" },
  { id: "dizziness", text: "In the past 12 months, have you lost your balance from dizziness or lost consciousness?" },
  { id: "chronic", text: "Have you been diagnosed with another chronic condition (for example diabetes, asthma, kidney disease, or cancer)?" },
  { id: "medication", text: "Are you currently taking prescription medication for a chronic condition?" },
  { id: "joints", text: "Do you have a bone, joint or soft-tissue problem (back, knee, shoulder, etc.) that exercise could make worse?" },
  { id: "supervised", text: "Has a doctor ever said you should only do medically supervised exercise?" },
  { id: "pregnancy", text: "Are you pregnant, or have you given birth in the past 12 months?" },
  { id: "surgery", text: "Have you had surgery or a significant injury in the past 12 months?" },
];

export type Clearance = "not_needed" | "have" | "will_get" | "declined";
export const CLEARANCE_LABEL: Record<Clearance, string> = {
  not_needed: "No concerns reported",
  have: "Has medical clearance",
  will_get: "Will get medical clearance",
  declined: "Chose to train without clearance",
};

// ------------------------------------------------------------------ waiver

export const WAIVER_TITLE = "Liability Waiver, Release and Informed Consent";

export const WAIVER: DocSection[] = [
  {
    heading: "Who this agreement is between",
    paragraphs: [
      `This agreement is between you (the "Client") and ${BUSINESS}, including its owner, coaches, employees, contractors and agents (together, "${BUSINESS}"). It covers all personal training, online coaching, programming, nutrition guidance, check-ins and other services ${BUSINESS} provides to you, in person or online, now and in the future (the "Services").`,
    ],
  },
  {
    heading: "1. Your health and medical clearance",
    paragraphs: [
      `You confirm that the answers you gave in your health screening are true and complete, and that you will tell ${BUSINESS} promptly about any change in your health, injuries, medications or pregnancy. ${BUSINESS} recommends that you consult a physician before starting any exercise or nutrition program, and you agree to do so if your health screening raised any concern. ${BUSINESS} does not provide medical care, diagnosis or treatment, and its coaches are not physicians or registered dietitians.`,
    ],
  },
  {
    heading: "2. Risks of exercise",
    paragraphs: ["You understand that physical exercise and changes in diet carry inherent risks, which can be reduced but not eliminated. These include, but are not limited to:"],
    bullets: [
      "muscle soreness, strains, sprains, and tendon or ligament injuries;",
      "fractures, dislocations, and back, neck or joint injuries;",
      "falls, collisions, and injuries from dropped weights or failing equipment;",
      "dizziness, fainting, heat illness, dehydration and low blood sugar;",
      "abnormal blood pressure, irregular heartbeat, heart attack, stroke and, in rare cases, death;",
      "digestive upset, fatigue and other effects of changing what and how much you eat.",
    ],
  },
  {
    heading: "3. Assumption of risk",
    emphasis: true,
    paragraphs: [
      "I UNDERSTAND THESE RISKS AND VOLUNTARILY CHOOSE TO PARTICIPATE IN THE SERVICES. I ASSUME FULL RESPONSIBILITY FOR ANY INJURY, ILLNESS, LOSS OR DAMAGE THAT MAY RESULT FROM MY PARTICIPATION, WHETHER IN A SUPERVISED SESSION OR WHEN TRAINING ON MY OWN.",
    ],
  },
  {
    heading: "4. Release and waiver of liability",
    emphasis: true,
    paragraphs: [
      `TO THE FULLEST EXTENT PERMITTED BY LAW, I RELEASE, WAIVE AND DISCHARGE ${BUSINESS.toUpperCase()} FROM ANY AND ALL CLAIMS, DEMANDS AND CAUSES OF ACTION FOR INJURY, ILLNESS, DEATH, OR LOSS OF OR DAMAGE TO PROPERTY ARISING OUT OF OR RELATED TO MY PARTICIPATION IN THE SERVICES, INCLUDING CLAIMS ARISING FROM THE ORDINARY NEGLIGENCE OF ${BUSINESS.toUpperCase()}. I AGREE NOT TO SUE ${BUSINESS.toUpperCase()} FOR ANY CLAIM RELEASED BY THIS AGREEMENT.`,
      "This release does not apply to gross negligence, recklessness or intentional misconduct, or to any claim that cannot be waived under Washington law.",
    ],
  },
  {
    heading: "5. Indemnity",
    paragraphs: [
      `You agree to indemnify and hold ${BUSINESS} harmless from claims, costs and reasonable attorney's fees brought by you or anyone on your behalf (including your family, heirs or estate) for claims released by this agreement, and from claims by third parties caused by your own actions.`,
    ],
  },
  {
    heading: "6. Training on your own and online coaching",
    paragraphs: [
      "When you train without a coach present, including workouts from this portal and online coaching, you are responsible for your exercise technique, your choice of weights, your equipment, your surroundings and having a spotter when needed. You agree to stop and contact your coach or a medical professional if you feel pain, dizziness, chest discomfort, shortness of breath beyond normal exertion, or anything unusual.",
    ],
  },
  {
    heading: "7. Nutrition guidance",
    paragraphs: [
      `Nutrition plans and advice from ${BUSINESS} are general guidance for healthy adults. They are not medical nutrition therapy and are not intended to diagnose, treat or prevent any disease. If you have diabetes, kidney or heart disease, a history of disordered eating, food allergies, are pregnant or breastfeeding, or take medication affected by diet, you agree to tell your coach and follow your physician's or registered dietitian's advice over any plan from ${BUSINESS}. You are responsible for checking food labels for allergens.`,
    ],
  },
  {
    heading: "8. Gyms and other facilities",
    paragraphs: [
      `In-person sessions may take place at gyms, studios, outdoors or in your home. ${BUSINESS} does not own or control third-party facilities or their equipment. You agree to follow each facility's rules, and you understand that a facility may require its own waiver or membership.`,
    ],
  },
  {
    heading: "9. Medical emergencies",
    paragraphs: [
      `If you are injured or become ill during a session, you authorize ${BUSINESS} to call emergency services and to give basic first aid. You are responsible for the cost of any emergency or medical care.`,
    ],
  },
  {
    heading: "10. Photos and personal information",
    paragraphs: [
      `Your progress photos, measurements and health information are stored securely in the ${BUSINESS} client portal and are visible only to you and your coach(es). ${BUSINESS} will not share or publish your photos, results or personal information without your separate written permission, except where required by law. You may request deletion of your data at any time; a copy of this signed agreement is kept as a legal record.`,
    ],
  },
  {
    heading: "11. No guarantee of results",
    paragraphs: ["Results depend on many factors, including your consistency, sleep, stress, genetics and health. No specific result is guaranteed."],
  },
  {
    heading: "12. Sessions, cancellations and payments",
    paragraphs: [
      "Sessions, cancellations and payments follow the booking and billing terms shown in the client portal at the time you book or buy. Late cancellations and no-shows may use a session credit. Memberships renew automatically until cancelled.",
    ],
  },
  {
    heading: "13. Communication",
    paragraphs: [`You agree that ${BUSINESS} may contact you by email, text message and through the client portal about your coaching, sessions and billing.`],
  },
  {
    heading: "14. General terms",
    paragraphs: [
      "This agreement is governed by the laws of the State of Washington. Any dispute will be brought in the courts of Clark County, Washington. If any part of this agreement is found unenforceable, the rest remains in full effect, and the unenforceable part is to be enforced to the greatest extent permitted. This agreement stays in effect for as long as you use the Services.",
      "Typing your name and selecting \"I agree\" is your electronic signature and has the same effect as a handwritten signature.",
    ],
  },
  {
    heading: "Acknowledgment",
    emphasis: true,
    paragraphs: [
      "I AM AT LEAST 18 YEARS OLD. I HAVE READ THIS AGREEMENT, I UNDERSTAND IT, AND I HAVE HAD THE CHANCE TO ASK QUESTIONS AND TO CONSULT A LAWYER IF I WISH. I UNDERSTAND THAT I AM GIVING UP SUBSTANTIAL RIGHTS, INCLUDING MY RIGHT TO SUE FOR CLAIMS RELEASED ABOVE, AND I SIGN IT VOLUNTARILY.",
    ],
  },
];

/** Plain text of a document, stored with each signature as the record of exactly what was signed. */
export function docToText(title: string, sections: DocSection[]): string {
  const out = [title.toUpperCase(), ""];
  for (const s of sections) {
    out.push(s.heading);
    for (const p of s.paragraphs ?? []) out.push(p);
    for (const b of s.bullets ?? []) out.push(`  • ${b}`);
    out.push("");
  }
  return out.join("\n").trim();
}
