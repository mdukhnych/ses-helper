import type {
  FileLibraryCategory,
  FileLibraryFileKind,
  FileLibraryItem,
  FileLibrarySortDirection,
  FileLibrarySortField,
} from './file-library';
import {
  getFileLibraryFileCategory,
  getFileLibraryFormatLabel,
} from './file-library';

export type InstructionCategory = FileLibraryCategory;
export type InstructionItem = FileLibraryItem;
export type InstructionSortField = FileLibrarySortField;
export type InstructionSortDirection = FileLibrarySortDirection;
export type InstructionFileKind = FileLibraryFileKind;

export type DocumentCategory = FileLibraryCategory;
export type DocumentItem = FileLibraryItem;

export type MotivationItem = FileLibraryItem;

export const getInstructionFileCategory = getFileLibraryFileCategory;
export const getInstructionFileFormatLabel = getFileLibraryFormatLabel;
