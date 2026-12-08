import test from "node:test";
import assert from "node:assert/strict";
import { analyzePatient, getModelInfo } from "../src/ai-engine.js";
import { validatePatientInput } from "../src/validation.js";

const clearSafety = {
  safety_chest: "no",
  safety_breathing: "no",
  safety_neurology: "no",
  safety_other_emergency: "no"
};

const patient = (overrides = {}) => ({
  age: 35, sex: "unspecified", pregnancyStatus: "",
  heightCm: 170, weightKg: 70, temperatureC: null,
  systolicBP: null, diastolicBP: null, heartRate: null,
  respiratoryRate: null, spo2: null, severity: 5,
  symptomDuration: "چند روز", symptoms: [], otherSymptoms: "",
  medicalHistory: "", medications: "", allergies: "",
  followUpAnswers: {},
  ...overrides
});

test("model identifies itself as an adaptive expert system, not trained ML", () => {
  const info = getModelInfo();
  assert.equal(info.externalApiRequired, false);
  assert.equal(info.trainedMachineLearningModel, false);
  assert.match(info.version, /^4\./);
});

test("first pass asks safety questions before presenting differential patterns", () => {
  const result = analyzePatient(patient({ symptoms: ["سردرد"] }));
  assert.equal(result.stage, "safety_screen");
  assert.equal(result.possiblePatterns.length, 0);
  assert.equal(result.followUpQuestions.length, 4);
  assert.equal(result.testsToDiscuss.length, 0);
});

test("positive safety answer stops routine reasoning", () => {
  const result = analyzePatient(patient({
    symptoms: ["خستگی"],
    followUpAnswers: { ...clearSafety, safety_neurology: "yes" }
  }));
  assert.equal(result.stage, "emergency");
  assert.equal(result.urgency.level, "emergency");
  assert.equal(result.possiblePatterns.length, 0);
  assert.equal(result.testsToDiscuss.length, 0);
});

test("uncertain safety answer does not produce false reassurance or routine tests", () => {
  const result = analyzePatient(patient({
    symptoms: ["خستگی"],
    followUpAnswers: { ...clearSafety, safety_breathing: "unsure" }
  }));
  assert.equal(result.stage, "safety_uncertain");
  assert.equal(result.possiblePatterns.length, 0);
  assert.equal(result.testsToDiscuss.length, 0);
});

test("one positive emergency-screen answer is enough to stop the flow", () => {
  const result = analyzePatient(patient({
    followUpAnswers: { safety_breathing: "yes" }
  }));
  assert.equal(result.stage, "emergency");
  assert.equal(result.followUpQuestions.length, 0);
});

test("symptom-based emergency trigger still overrides the interview", () => {
  const result = analyzePatient(patient({ symptoms: ["درد قفسه سینه", "تنگی نفس شدید"] }));
  assert.equal(result.urgency.level, "emergency");
  assert.equal(result.possiblePatterns.length, 0);
  assert.equal(result.testsToDiscuss.length, 0);
});

test("adaptive questions are selected from missing criteria in an initial diabetes-like pattern", () => {
  const result = analyzePatient(patient({
    symptoms: ["تشنگی زیاد", "تکرر ادرار"],
    followUpAnswers: clearSafety
  }));
  assert.equal(result.stage, "clinical_followup");
  assert.ok(result.possiblePatterns.some((p) => p.id === "diabetes_pattern"));
  assert.ok(result.followUpQuestions.some((q) => q.id === "criterion_weight_loss"));
  assert.equal(result.testsToDiscuss.length, 0);
});

test("yes answer to an adaptive question becomes explicit supporting evidence", () => {
  const result = analyzePatient(patient({
    symptoms: ["تشنگی زیاد", "تکرر ادرار"],
    followUpAnswers: { ...clearSafety, criterion_weight_loss: "yes" }
  }));
  const diabetes = result.possiblePatterns.find((p) => p.id === "diabetes_pattern");
  assert.ok(diabetes);
  assert.ok(diabetes.supportingEvidence.includes("کاهش وزن ناخواسته"));
});

test("explicitly denied criteria are reported as absent rather than counted as positive", () => {
  const result = analyzePatient(patient({
    symptoms: ["تشنگی زیاد", "تکرر ادرار"],
    followUpAnswers: { ...clearSafety, criterion_weight_loss: "no" }
  }));
  const diabetes = result.possiblePatterns.find((p) => p.id === "diabetes_pattern");
  assert.ok(diabetes);
  assert.ok(diabetes.reportedAbsentEvidence.includes("کاهش وزن ناخواسته"));
  assert.equal(diabetes.supportingEvidence.includes("کاهش وزن ناخواسته"), false);
});

test("clinician discussion tests appear after adaptive interview is completed", () => {
  const answers = { ...clearSafety };
  const initial = analyzePatient(patient({
    symptoms: ["تشنگی زیاد", "تکرر ادرار", "کاهش وزن", "خستگی", "تاری دید"],
    followUpAnswers: answers
  }));
  let current = initial;
  for (let round = 0; round < 3 && current.followUpQuestions.length; round += 1) {
    for (const q of current.followUpQuestions) answers[q.id] = q.type === "yesno" ? "no" : "ثبت نشده";
    current = analyzePatient(patient({
      symptoms: ["تشنگی زیاد", "تکرر ادرار", "کاهش وزن", "خستگی", "تاری دید"],
      followUpAnswers: { ...answers }
    }));
  }
  assert.equal(current.stage, "complete");
  assert.ok(current.testsToDiscuss.some((t) => t.name.includes("HbA1c")));
  assert.ok(current.summaryForClinician.includes("خلاصه آماده ارائه به پزشک"));
});

test("negated symptoms in free text are not counted as positive evidence", () => {
  const result = analyzePatient(patient({
    followUpAnswers: clearSafety,
    otherSymptoms: "تب ندارم و سرفه ندارم"
  }));
  assert.equal(result.possiblePatterns.some((p) => p.id === "viral_respiratory_pattern"), false);
});

test("fever and flank pain surface urgent evaluation", () => {
  const result = analyzePatient(patient({ symptoms: ["تب", "درد پهلو", "لرز"] }));
  assert.equal(result.urgency.level, "urgent");
  assert.equal(result.stage, "urgent_review");
});

test("validation requires age and privacy consent", () => {
  const result = validatePatientInput({ age: 34, privacyConsent: false });
  assert.equal(result.ok, false);
});

test("validation rejects impossible blood pressure ordering", () => {
  const result = validatePatientInput({ age: 34, systolicBP: 70, diastolicBP: 90, privacyConsent: true });
  assert.equal(result.ok, false);
});

test("validation rejects unsupported answer values for yes/no follow-up questions", () => {
  const result = validatePatientInput({
    age: 34, privacyConsent: true,
    followUpAnswers: { safety_chest: "maybe" }
  });
  assert.equal(result.ok, false);
});
