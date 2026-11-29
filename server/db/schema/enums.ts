import { pgEnum } from 'drizzle-orm/pg-core'

export const userRole = pgEnum('user_role', ['admin', 'user'])
export const userStatus = pgEnum('user_status', ['active', 'disabled', 'pending'])
export const cookbookRole = pgEnum('cookbook_role', ['owner', 'editor', 'viewer'])
export const cookbookVisibility = pgEnum('cookbook_visibility', ['members', 'instance'])
export const recipeStatus = pgEnum('recipe_status', ['draft', 'published'])
export const alertKind = pgEnum('alert_kind', ['note', 'tip', 'important', 'warning', 'caution'])
export const mediaStatus = pgEnum('media_status', ['pending', 'ready', 'failed'])
export const actorType = pgEnum('actor_type', ['user', 'api_token', 'oauth_client', 'system'])
export const listRole = pgEnum('list_role', ['owner', 'editor'])
