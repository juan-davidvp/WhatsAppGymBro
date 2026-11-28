/**
 * @gymbro/content — textos y catálogos versionados, transcritos de
 * `vault/output/sdd/contenido/`. Ninguna cadena para el usuario vive fuera de aquí.
 */
export * from './schemas.js';
export { MESSAGE_TEMPLATES, WEEKLY_PHRASES, PROHIBITED_EXPRESSIONS } from './templates.js';
export { LEVELS, ACHIEVEMENTS } from './achievements.js';
export { EXERCISES, EXERCISE_ALIASES, EXPRESS_EXCEPTIONS, ROUTINE_CATALOG } from './exercises.js';
export { FOODS, FREQUENT_MEAL_TEMPLATES } from './foods.js';
export { ALERT_CATEGORIES_CATALOG, ALERT_EXPRESSIONS_VALIDATED } from './alerts.js';
export {
  PRIVACY_POLICY_VERSION,
  renderCareResponse,
  renderTemplate,
  templateById,
} from './lookup.js';
export {
  PARQ_FORM_URL,
  SCOFF_QUESTION_TEMPLATE_IDS,
  renderFoodBodyPositive,
  renderPreActivityPrompt,
} from './screenings.js';
export {
  HOME_EQUIPMENT_OPTIONS,
  SESSION_NAMES,
  WEEKDAY_BUTTON_LABELS,
  WEEKDAY_NAMES,
} from './onboarding.js';
export { BOT_COMMANDS, MAIN_KEYBOARD } from './navigation.js';
export {
  ROUTINE_ERROR_REASONS,
  ROUTINE_PATTERN_BUTTONS,
  ROUTINE_SWITCH_LABEL,
  ROUTINE_UNIT_BUTTONS,
  routineErrorLines,
  routineSessionName,
  sessionName,
} from './routine.js';
export { EXPORT_CSV, EXPORT_JSON_FILE, EXPORT_ZIP_PREFIX, type ExportCsvKey } from './export.js';
export { LAB_NO_DATA, labDecimal, labMealEntry, labPercent } from './lab.js';
export { WEEK_LINE_SYMBOLS, renderWeekLine, type WeekLineMark } from './week-line.js';
export { QUEST_LABELS, type QuestLabelKind } from './quests.js';
export {
  MONTH_ABBREVIATIONS,
  NO_PURPOSES_OFF,
  PURPOSE_NAMES,
  e1rmSuffix,
  pauseOptionLabel,
  weightStepLabel,
  type NamedPurpose,
} from './messages.js';
export { FAVORITE_DELETE_PREFIX, FAVORITE_EDIT_PREFIX, PROTEIN_BAR, proteinBar } from './meals.js';
