/**
 * Заготовка типів бази даних Supabase для SES-helper.
 * Після створення перших таблиць і міграцій цей файл генерується автоматично
 * через Supabase CLI (`supabase gen types typescript`) або MCP.
 */
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: Record<string, never>;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
