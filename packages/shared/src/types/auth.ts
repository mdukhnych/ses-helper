/**
 * Ролі користувачів у системі SES-helper.
 * ВАЖЛИВО: у Supabase ролі зберігаються в таблиці профілів / app_metadata,
 * ніколи не в user_metadata (який користувач може змінити самостійно).
 */
export type UserRole = 'admin' | 'editor' | 'reader';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Адміністратор',
  editor: 'Редактор',
  reader: 'Читач',
};

export interface UserProfile {
  id: string;
  email: string;
  fullName: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}
