"use client";

import type { MotivationItem } from "@ses-helper/shared";
import { FileLibraryView } from "@/components/knowledge/file-library-view";
import type {
  FileLibraryActions,
  FileLibraryLabels,
} from "@/components/knowledge/file-library-types";
import {
  batchCreateMotivationsAction,
  createMotivationAction,
  deleteMotivationAction,
  deleteMotivationsByIdsAction,
  toggleMotivationActiveAction,
  updateMotivationAction,
} from "./actions";

interface MotivationsViewProps {
  motivations: MotivationItem[];
  isAdmin: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
}

const MOTIVATION_ACTIONS: FileLibraryActions = {
  createItem: createMotivationAction,
  batchCreateItems: batchCreateMotivationsAction,
  updateItem: updateMotivationAction,
  toggleItemActive: toggleMotivationActiveAction,
  deleteItem: deleteMotivationAction,
  deleteItemsByIds: deleteMotivationsByIdsAction,
};

const MOTIVATION_LABELS: FileLibraryLabels = {
  rowIdPrefix: "motivation",
  emptyIcon: "award",
  totalTooltipPrefix: "Усього мотивацій",
  searchAriaLabel: "Пошук мотивацій",
  allItemsLabel: "Усі мотивації",
  addButtonLabel: "Додати мотивацію",
  editAriaLabel: "Редагувати мотивацію",
  deleteAriaLabel: "Видалити мотивацію",
  createDialogTitle: "Додати мотивації",
  editDialogTitle: "Редагувати мотивацію",
  createTabAriaLabel: "Режим додавання мотивацій",
  titlePlaceholder: "Наприклад: Мотивація SES Protoria S26 National FSM",
  activeCheckboxLabel: "Показувати працівникам і магазинам (діюча)",
  missingTitleError: "Вкажіть назву мотивації.",
  missingFileError: "Оберіть файл з описом мотивації.",
  saveErrorFallback: "Не вдалося зберегти мотивацію.",
  clearTriggerPrefix: "Видалити відфільтровані мотивації",
  clearDialogTitlePrefix: "Видалити мотивації",
  clearDialogItemGenitive: "мотивацій",
  emptyTitle: "Діючих мотивацій поки немає",
  emptyAdminHint:
    "Додайте файл з умовами діючої мотивації або завантажте одразу кілька файлів пакетом (PDF, фото, Word, Excel/CSV).",
  emptyUserHint: "Адміністратор ще не додав файли діючих мотивацій у цей розділ.",
  noMatchTitle: "За пошуковим запитом мотивацій не знайдено",
  previewFallbackHeading: "Опис мотивації",
};

export function MotivationsView({
  motivations,
  isAdmin,
  pageTitle,
  isSectionHidden = false,
}: MotivationsViewProps) {
  return (
    <FileLibraryView
      items={motivations}
      enableCategories={false}
      isAdmin={isAdmin}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
      actions={MOTIVATION_ACTIONS}
      labels={MOTIVATION_LABELS}
    />
  );
}
