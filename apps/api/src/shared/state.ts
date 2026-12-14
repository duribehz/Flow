import type { Executor } from "@/infrastructure/database/client.js";
import type { UserRole } from "@/modules/users/entities/user.js";

export type State = {
  Variables: {
    db: Executor;
    userId: string;
    userName: string;
    userRole: UserRole;
    branchId: string | null;
    sessionId: string;
    sessionTokenHash: string;
  };
};
