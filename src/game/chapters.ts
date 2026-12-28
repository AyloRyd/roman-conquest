import { NORTH } from './north';
import { THIRTY } from './thirty';

/** Сценарии, которые целиком описаны одним файлом: расклад, история и тексты. Новый сценарий добавляется сюда и в `ScenarioId`. */
export const CHAPTERS = { thirty: THIRTY, north: NORTH };
export type ChapterId = keyof typeof CHAPTERS;
export const CHAPTER_IDS = Object.keys(CHAPTERS) as ChapterId[];
/** Описание сценария, если он из таких. */
export const chapterOf = (id: string) => (id in CHAPTERS ? CHAPTERS[id as ChapterId] : undefined);
