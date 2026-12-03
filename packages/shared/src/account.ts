import { z } from "zod";

export const ACCOUNT_STATUSES = ["pending", "active", "deleted"] as const;
export const accountStatusSchema = z.enum(ACCOUNT_STATUSES);
export type AccountStatus = z.infer<typeof accountStatusSchema>;

/** Una cuenta puede tener varios roles, cada uno con su propio estado (decisión D2). */
export const ROLES = ["customer", "merchant", "courier", "admin"] as const;
export const roleSchema = z.enum(ROLES);
export type Role = z.infer<typeof roleSchema>;

export const ROLE_STATUSES = ["pending", "approved", "rejected", "suspended", "revoked"] as const;
export const roleStatusSchema = z.enum(ROLE_STATUSES);
export type RoleStatus = z.infer<typeof roleStatusSchema>;
