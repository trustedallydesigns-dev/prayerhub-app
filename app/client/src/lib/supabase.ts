import { createClient } from "@supabase/supabase-js";

// Public anon keys — safe to expose client-side (RLS controls access).
const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string) ||
  "https://baaerzqcokytvmiustxc.supabase.co";
const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJhYWVyenFjb2t5dHZtaXVzdHhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxNDYxNDgsImV4cCI6MjA5MTcyMjE0OH0.9ehN8lGNO77NiE6j6uQ4RJI7lrHBwuHxcAUpNwv_xPk";

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
