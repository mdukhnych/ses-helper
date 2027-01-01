export interface FileLibraryActionState {
  status: "idle" | "success" | "error";
  message: string | null;
}

export interface FileLibraryCategoryActions {
  createCategory: (name: string) => Promise<FileLibraryActionState>;
  renameCategory: (
    categoryId: string,
    name: string
  ) => Promise<FileLibraryActionState>;
  moveCategory: (
    categoryId: string,
    direction: "up" | "down"
  ) => Promise<FileLibraryActionState>;
  deleteCategory: (categoryId: string) => Promise<FileLibraryActionState>;
}

export interface FileLibraryActions
  extends Partial<FileLibraryCategoryActions> {
  createItem: (formData: FormData) => Promise<FileLibraryActionState>;
  batchCreateItems: (formData: FormData) => Promise<FileLibraryActionState>;
  updateItem: (formData: FormData) => Promise<FileLibraryActionState>;
  toggleItemActive: (
    itemId: string,
    nextActive: boolean
  ) => Promise<FileLibraryActionState>;
  deleteItem: (itemId: string) => Promise<FileLibraryActionState>;
  deleteItemsByIds: (ids: string[]) => Promise<FileLibraryActionState>;
}

export interface FileLibraryLabels {
  rowIdPrefix: string;
  emptyIcon: "book" | "file" | "award";
  totalTooltipPrefix: string;
  searchAriaLabel: string;
  allItemsLabel: string;
  addButtonLabel: string;
  editAriaLabel: string;
  deleteAriaLabel: string;
  createDialogTitle: string;
  editDialogTitle: string;
  createTabAriaLabel: string;
  titlePlaceholder: string;
  categorySelectAriaLabel?: string;
  activeCheckboxLabel: string;
  missingTitleError: string;
  missingFileError: string;
  saveErrorFallback: string;
  categoriesDialogTitle?: string;
  categoriesDialogDescription?: string;
  categoryNewPlaceholder?: string;
  clearTriggerPrefix: string;
  clearDialogTitlePrefix: string;
  clearDialogItemGenitive: string;
  emptyTitle: string;
  emptyAdminHint: string;
  emptyUserHint: string;
  noMatchTitle: string;
  previewFallbackHeading: string;
}
