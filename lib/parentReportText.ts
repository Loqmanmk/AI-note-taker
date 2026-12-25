/** Texts of the parent report page, in the three languages of FocusNotes. */
export type ReportLanguage = "fr" | "ar" | "en";

export function reportLanguage(
  requested: string | undefined,
  acceptLanguage: string | null,
): ReportLanguage {
  const pick = (value: string) =>
    value.startsWith("ar")
      ? "ar"
      : value.startsWith("en")
        ? "en"
        : value.startsWith("fr")
          ? "fr"
          : null;
  return (
    pick(requested ?? "") ?? pick((acceptLanguage ?? "").toLowerCase()) ?? "fr"
  );
}

const arCount = (
  n: number,
  one: string,
  two: string,
  few: string,
  many: string,
) =>
  n === 1
    ? one
    : n === 2
      ? two
      : n % 100 >= 3 && n % 100 <= 10
        ? `${n} ${few}`
        : `${n} ${many}`;

export const REPORT_TEXT = {
  fr: {
    title: "Rapport de la semaine",
    week: (from: string, to: string) => `Du ${from} au ${to}`,
    classes: "Cours enregistrés",
    time: "Temps de cours",
    reviewDays: "Jours de révision",
    outOfWeek: (n: number) => `${n} / 7`,
    streak: "Série",
    days: (n: number) => (n <= 1 ? `${n} jour` : `${n} jours`),
    hours: (minutes: number) =>
      minutes < 60
        ? `${minutes} min`
        : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`,
    accuracy: (pct: number, cards: number) =>
      `${pct} % de bonnes réponses sur ${cards} questions`,
    noReview: "Pas encore de révision cette semaine.",
    subjectsThisWeek: "Matières de la semaine",
    subjects: "Préparation aux examens",
    ready: (pct: number) => `Prêt à ${pct} %`,
    toWork: "À travailler",
    exam: (days: number) =>
      days === 0
        ? "Examen aujourd’hui"
        : days === 1
          ? "Examen demain"
          : `Examen dans ${days} jours`,
    none: "Aucun cours enregistré pour l’instant.",
    privacy:
      "Ce rapport est partagé par l’élève, qui peut l’arrêter à tout moment. Ses notes, ses enregistrements et ses réponses restent privés.",
    gone: "Ce lien ne fonctionne plus. L’élève a peut-être arrêté le partage.",
    needsPlan:
      "Ce rapport fait partie de FocusNotes Premium. Il réapparaîtra quand l’élève aura de nouveau Premium.",
    unavailable:
      "Le rapport n’est pas disponible pour le moment. Réessayez plus tard.",
  },
  ar: {
    title: "تقرير الأسبوع",
    week: (from: string, to: string) => `من ${from} إلى ${to}`,
    classes: "الدروس المسجلة",
    time: "مدة الدروس",
    reviewDays: "أيام المراجعة",
    // "4 / 7" would read as "7 / 4" right to left.
    outOfWeek: (n: number) => `${n} من 7`,
    streak: "السلسلة",
    days: (n: number) =>
      n === 0 ? "0 يوم" : arCount(n, "يوم واحد", "يومان", "أيام", "يومًا"),
    hours: (minutes: number) =>
      minutes < 60
        ? `${minutes} د`
        : `${Math.floor(minutes / 60)} س ${String(minutes % 60).padStart(2, "0")} د`,
    accuracy: (pct: number, cards: number) =>
      `${pct}% إجابات صحيحة من ${cards} سؤالًا`,
    noReview: "لا توجد مراجعة هذا الأسبوع بعد.",
    subjectsThisWeek: "مواد هذا الأسبوع",
    subjects: "الاستعداد للامتحانات",
    ready: (pct: number) => `جاهز بنسبة ${pct}%`,
    toWork: "يحتاج إلى عمل",
    exam: (days: number) =>
      days === 0
        ? "الامتحان اليوم"
        : days === 1
          ? "الامتحان غدًا"
          : `الامتحان بعد ${arCount(days, "يوم واحد", "يومين", "أيام", "يومًا")}`,
    none: "لا توجد دروس مسجلة بعد.",
    privacy:
      "يشارك التلميذ هذا التقرير ويمكنه إيقافه في أي وقت. تبقى ملاحظاته وتسجيلاته وإجاباته خاصة.",
    gone: "هذا الرابط لم يعد يعمل. ربما أوقف التلميذ المشاركة.",
    needsPlan:
      "هذا التقرير جزء من FocusNotes Premium. سيظهر من جديد عندما يعود التلميذ إلى Premium.",
    unavailable: "التقرير غير متاح حاليًا. حاول لاحقًا.",
  },
  en: {
    title: "Weekly report",
    week: (from: string, to: string) => `${from} to ${to}`,
    classes: "Classes recorded",
    time: "Class time",
    reviewDays: "Review days",
    outOfWeek: (n: number) => `${n} / 7`,
    streak: "Streak",
    days: (n: number) => (n === 1 ? "1 day" : `${n} days`),
    hours: (minutes: number) =>
      minutes < 60
        ? `${minutes} min`
        : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`,
    accuracy: (pct: number, cards: number) =>
      `${pct}% right answers out of ${cards} questions`,
    noReview: "No review yet this week.",
    subjectsThisWeek: "Subjects this week",
    subjects: "Exam readiness",
    ready: (pct: number) => `${pct}% ready`,
    toWork: "To work on",
    exam: (days: number) =>
      days === 0
        ? "Exam today"
        : days === 1
          ? "Exam tomorrow"
          : `Exam in ${days} days`,
    none: "No class recorded yet.",
    privacy:
      "The student shares this report and can stop at any time. Their notes, recordings and answers stay private.",
    gone: "This link no longer works. The student may have stopped sharing.",
    needsPlan:
      "This report is part of FocusNotes Premium. It will come back when the student has Premium again.",
    unavailable: "The report is not available right now. Try again later.",
  },
} satisfies Record<ReportLanguage, unknown>;
