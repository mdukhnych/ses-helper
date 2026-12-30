"use client";

import type {
  InstructionCategory,
  InstructionItem,
} from "@ses-helper/shared";
import { FileLibraryView } from "@/components/knowledge/file-library-view";
import type {
  FileLibraryActions,
  FileLibraryLabels,
} from "@/components/knowledge/file-library-types";
import {
  batchCreateInstructionsAction,
  createInstructionAction,
  createInstructionCategoryAction,
  deleteInstructionAction,
  deleteInstructionCategoryAction,
  deleteInstructionsByIdsAction,
  moveInstructionCategoryAction,
  renameInstructionCategoryAction,
  toggleInstructionActiveAction,
  updateInstructionAction,
} from "./actions";

interface InstructionsViewProps {
  instructions: InstructionItem[];
  categories: InstructionCategory[];
  isAdmin: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
}

const INSTRUCTION_ACTIONS: FileLibraryActions = {
  createCategory: createInstructionCategoryAction,
  renameCategory: renameInstructionCategoryAction,
  moveCategory: moveInstructionCategoryAction,
  deleteCategory: deleteInstructionCategoryAction,
  createItem: createInstructionAction,
  batchCreateItems: batchCreateInstructionsAction,
  updateItem: updateInstructionAction,
  toggleItemActive: toggleInstructionActiveAction,
  deleteItem: deleteInstructionAction,
  deleteItemsByIds: deleteInstructionsByIdsAction,
};

const INSTRUCTION_LABELS: FileLibraryLabels = {
  rowIdPrefix: "instruction",
  emptyIcon: "book",
  totalTooltipPrefix: "Усього інструкцій",
  searchAriaLabel: "Пошук та фільтри інструкцій",
  allItemsLabel: "Усі інструкції",
  addButtonLabel: "Додати інструкцію",
  editAriaLabel: "Редагувати інструкцію",
  deleteAriaLabel: "Видалити інструкцію",
  createDialogTitle: "Додати інструкції",
  editDialogTitle: "Редагувати інструкцію",
  createTabAriaLabel: "Режим додавання інструкцій",
  titlePlaceholder: "Наприклад: Інструкція оформлення Trade-In",
  categorySelectAriaLabel: "Категорія інструкції",
  activeCheckboxLabel: "Показувати працівникам і магазинам (активна)",
  missingTitleError: "Вкажіть назву інструкції.",
  missingFileError: "Оберіть файл інструкції.",
  saveErrorFallback: "Не вдалося зберегти інструкцію.",
  categoriesDialogTitle: "Категорії інструкцій",
  categoriesDialogDescription:
    "Керуйте довідником категорій. При видаленні категорії файли інструкцій залишаються (переходять у «Без категорії»).",
  categoryNewPlaceholder: "Нова категорія (напр. Касові операції)",
  clearTriggerPrefix: "Видалити відфільтровані інструкції",
  clearDialogTitlePrefix: "Видалити інструкції",
  clearDialogItemGenitive: "інструкцій",
  emptyTitle: "Інструкцій поки немає",
  emptyAdminHint:
    "Додайте першу інструкцію або завантажте одразу кілька файлів пакетом (PDF, фото, Word, Excel/CSV).",
  emptyUserHint: "Адміністратор ще не додав файли інструкцій у цей розділ.",
  noMatchTitle: "За вибраними фільтрами інструкцій не знайдено",
  previewFallbackHeading: "Перегляд інструкції",
};

export function InstructionsView({
  instructions,
  categories,
  isAdmin,
  pageTitle,
  isSectionHidden = false,
}: InstructionsViewProps) {
  return (
    <FileLibraryView
      items={instructions}
      categories={categories}
      isAdmin={isAdmin}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
      actions={INSTRUCTION_ACTIONS}
      labels={INSTRUCTION_LABELS}
    />
  );
}
