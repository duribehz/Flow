type NamedUser = { userName: string; firstName?: string | null; lastName?: string | null };

/** "Nombre Apellidos", or null for older users registered before names existed. */
export function fullName(user: NamedUser) {
  const name = [user.firstName, user.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(" ");
  return name || null;
}

export function displayName(user: NamedUser) {
  return fullName(user) ?? user.userName;
}

export function userInitials(user: NamedUser) {
  const first = user.firstName?.trim();
  const last = user.lastName?.trim();
  if (first && last) return `${first[0]}${last[0]}`.toUpperCase();
  return user.userName.slice(0, 2).toUpperCase();
}
