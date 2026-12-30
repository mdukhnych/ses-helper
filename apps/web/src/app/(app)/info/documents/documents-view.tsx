"use client";

import type { DocumentCategory, DocumentItem } from "@ses-helper/shared";
import { FileLibraryView } from "@/components/knowledge/file-library-view";
import type {
  FileLibraryActions,
  FileLibraryLabels,
} from "@/components/knowledge/file-library-types";
import {
  batchCreateDocumentsAction,
  createDocumentAction,
  createDocumentCategoryAction,
  deleteDocumentAction,
  deleteDocumentCategoryAction,
  deleteDocumentsByIdsAction,
  moveDocumentCategoryAction,
  renameDocumentCategoryAction,
  toggleDocumentActiveAction,
  updateDocumentAction,
} from "./actions";

interface DocumentsViewProps {
  documents: DocumentItem[];
  categories: DocumentCategory[];
  isAdmin: boolean;
  pageTitle: string;
  isSectionHidden?: boolean;
}

const DOCUMENT_ACTIONS: FileLibraryActions = {
  createCategory: createDocumentCategoryAction,
  renameCategory: renameDocumentCategoryAction,
  moveCategory: moveDocumentCategoryAction,
  deleteCategory: deleteDocumentCategoryAction,
  createItem: createDocumentAction,
  batchCreateItems: batchCreateDocumentsAction,
  updateItem: updateDocumentAction,
  toggleItemActive: toggleDocumentActiveAction,
  deleteItem: deleteDocumentAction,
  deleteItemsByIds: deleteDocumentsByIdsAction,
};

const DOCUMENT_LABELS: FileLibraryLabels = {
  rowIdPrefix: "document",
  emptyIcon: "file",
  totalTooltipPrefix: "Усього документів",
  searchAriaLabel: "Пошук та фільтри документів",
  allItemsLabel: "Усі документи",
  addButtonLabel: "Додати документ",
  editAriaLabel: "Редагувати документ",
  deleteAriaLabel: "Видалити документ",
  createDialogTitle: "Додати документи",
  editDialogTitle: "Редагувати документ",
  createTabAriaLabel: "Режим додавання документів",
  titlePlaceholder: "Наприклад: Заява на повернення товару",
  categorySelectAriaLabel: "Категорія документа",
  activeCheckboxLabel: "Показувати працівникам і магазинам (активний)",
  missingTitleError: "Вкажіть назву документа.",
  missingFileError: "Оберіть файл документа.",
  saveErrorFallback: "Не вдалося зберегти документ.",
  categoriesDialogTitle: "Категорії документів",
  categoriesDialogDescription:
    "Керуйте довідником категорій. При видаленні категорії файли документів залишаються (переходять у «Без категорії»).",
  categoryNewPlaceholder: "Нова категорія (напр. Заяви клієнтів)",
  clearTriggerPrefix: "Видалити відфільтровані документи",
  clearDialogTitlePrefix: "Видалити документи",
  clearDialogItemGenitive: "документів",
  emptyTitle: "Документів поки немає",
  emptyAdminHint:
    "Додайте перший документ чи бланк або завантажте одразу кілька файлів пакетом (PDF, фото, Word, Excel/CSV).",
  emptyUserHint: "Адміністратор ще не додав файли документів у цей розділ.",
  noMatchTitle: "За вибраними фільтрами документів не знайдено",
  previewFallbackHeading: "Перегляд документа",
};

export function DocumentsView({
  documents,
  categories,
  isAdmin,
  pageTitle,
  isSectionHidden = false,
}: DocumentsViewProps) {
  return (
    <FileLibraryView
      items={documents}
      categories={categories}
      isAdmin={isAdmin}
      pageTitle={pageTitle}
      isSectionHidden={isSectionHidden}
      actions={DOCUMENT_ACTIONS}
      labels={DOCUMENT_LABELS}
    />
  );
}
