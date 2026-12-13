import { useState } from "react";
import { Pencil, Plus, RefreshCw, RotateCcw, UsersRound, X } from "lucide-react";

import type { User } from "@/api/generated/models";
import {
  deleteUsersUserId,
  deleteUsersUserIdPermanent,
  patchUsersUserId,
  useGetUsers,
} from "@/api/generated/users/users";
import { useGetBranches } from "@/api/generated/branches/branches";
import { ApiError } from "@/api/http-client";
import { TableCard } from "@/components/operational/data-table";
import { displayName, fullName } from "@/lib/user-name";
import { DeleteIconButton } from "@/components/operational/delete-row-button";
import { PageFrame, PageHeader } from "@/components/operational/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CreateUserDialog } from "./create-user-dialog";
import { EditUserDialog } from "./edit-user-dialog";

export function UsersPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User>();
  const [actionError, setActionError] = useState("");
  const [pendingUserId, setPendingUserId] = useState<string>();
  const usersQuery = useGetUsers<ApiError>();
  const branchesQuery = useGetBranches<ApiError>();
  const allUsers = usersQuery.data?.status === 200 ? usersQuery.data.data.data : [];
  const users = allUsers.filter((user) => user.active);
  const inactiveUsers = allUsers.filter((user) => !user.active);
  const [isInactiveOpen, setIsInactiveOpen] = useState(false);
  const [inactiveError, setInactiveError] = useState("");
  const branches = branchesQuery.data?.data.data ?? [];
  const isLoading = usersQuery.isLoading || branchesQuery.isLoading;
  const error = usersQuery.error ?? branchesQuery.error;

  async function toggleActive(user: User) {
    const message = user.active
      ? `¿Desactivar a ${displayName(user)}? Ya no podrá iniciar sesión, pero su historial se conserva.`
      : `¿Reactivar a ${displayName(user)}?`;
    if (!window.confirm(message)) return;
    setActionError("");
    setPendingUserId(user.id);
    try {
      if (user.active) {
        await deleteUsersUserId(user.id);
      } else {
        await patchUsersUserId(user.id, { active: true });
      }
      await usersQuery.mutate();
    } catch (cause) {
      setActionError(
        cause instanceof ApiError && cause.status === 400
          ? "No puedes desactivar tu propio usuario."
          : "No pudimos actualizar el usuario. Inténtalo de nuevo.",
      );
    } finally {
      setPendingUserId(undefined);
    }
  }

  async function deletePermanently(user: User) {
    setInactiveError("");
    setPendingUserId(user.id);
    try {
      await deleteUsersUserIdPermanent(user.id);
      await usersQuery.mutate();
      return true;
    } catch (cause) {
      setInactiveError(
        cause instanceof ApiError && cause.status === 409
          ? "Primero desactiva al usuario para poder borrarlo."
          : "No pudimos borrar el usuario. Inténtalo de nuevo.",
      );
      return false;
    } finally {
      setPendingUserId(undefined);
    }
  }

  return (
    <>
      <PageFrame>
        <PageHeader
          title="Usuarios"
          description="Administra las cuentas y los permisos de acceso de tu equipo."
          actions={
            <>
              <Button variant="outline" onClick={() => setIsInactiveOpen(true)}>
                Ver usuarios desactivados
              </Button>
              <Button onClick={() => setIsCreateOpen(true)}>
                <Plus /> Crear usuario
              </Button>
            </>
          }
        />

        {isLoading && (
          <Card className="p-8 text-center text-muted-foreground">Cargando usuarios…</Card>
        )}
        {!isLoading && error && (
          <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <p>No pudimos cargar los usuarios.</p>
            <Button
              variant="outline"
              onClick={() => void Promise.all([usersQuery.mutate(), branchesQuery.mutate()])}
            >
              <RefreshCw /> Intentar de nuevo
            </Button>
          </Card>
        )}
        {!isLoading && !error && users.length === 0 && allUsers.length === 0 && (
          <Card className="p-8">
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <UsersRound />
                </EmptyMedia>
                <EmptyTitle>Aún no hay usuarios</EmptyTitle>
                <EmptyDescription>Crea cuentas para el equipo de Flow.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </Card>
        )}
        {actionError && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {actionError}
          </p>
        )}
        {!isLoading && !error && users.length > 0 && (
          <TableCard>
            <Table className="min-w-[620px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Usuario</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead className="hidden md:table-cell">Sucursal</TableHead>
                  <TableHead className="w-px">
                    <span className="sr-only">Acciones</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <p className="font-medium">{fullName(user) ?? "Sin nombre"}</p>
                      <p className="text-xs text-muted-foreground">@{user.userName}</p>
                    </TableCell>
                    <TableCell>{roleLabel(user.role)}</TableCell>
                    <TableCell className="hidden md:table-cell">
                      {user.branch?.name ?? "Todas las sucursales"}
                    </TableCell>
                    <TableCell className="w-px whitespace-nowrap text-right">
                      {user.role === "super_admin" ? (
                        <span className="text-xs text-muted-foreground">Protegido</span>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" onClick={() => setEditingUser(user)}>
                            <Pencil /> Editar
                          </Button>
                          <DeleteIconButton
                            aria-label={`Desactivar ${user.userName}`}
                            title="Desactivar"
                            isPending={pendingUserId === user.id}
                            disabled={pendingUserId === user.id}
                            onClick={() => void toggleActive(user)}
                          />
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableCard>
        )}
      </PageFrame>

      {isInactiveOpen && (
        <InactiveUsersDialog
          users={inactiveUsers}
          pendingUserId={pendingUserId}
          error={inactiveError}
          onReactivate={(user) => void toggleActive(user)}
          onDelete={deletePermanently}
          onClose={() => {
            setInactiveError("");
            setIsInactiveOpen(false);
          }}
        />
      )}

      {editingUser && (
        <EditUserDialog
          user={editingUser}
          branches={branches}
          onClose={() => setEditingUser(undefined)}
          onSaved={() => usersQuery.mutate()}
        />
      )}

      {isCreateOpen && (
        <CreateUserDialog
          branches={branches}
          onClose={() => setIsCreateOpen(false)}
          onCreated={() => usersQuery.mutate()}
        />
      )}
    </>
  );
}

function InactiveUsersDialog({
  users,
  pendingUserId,
  error,
  onReactivate,
  onDelete,
  onClose,
}: {
  users: User[];
  pendingUserId?: string;
  error: string;
  onReactivate: (user: User) => void;
  onDelete: (user: User) => Promise<boolean>;
  onClose: () => void;
}) {
  const [confirmingId, setConfirmingId] = useState<string>();

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/10 supports-backdrop-filter:backdrop-blur-xs p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="inactive-users-title"
        className="w-full max-w-lg rounded-xl bg-background shadow-xl ring-1 ring-foreground/10"
      >
        <div className="flex items-start justify-between border-b px-6 py-5">
          <div>
            <h2 id="inactive-users-title" className="text-xl font-semibold">
              Usuarios desactivados
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Reactívalos para que vuelvan a iniciar sesión o bórralos definitivamente.
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Cerrar" onClick={onClose}>
            <X />
          </Button>
        </div>
        <div className="max-h-[60vh] space-y-2 overflow-y-auto p-6">
          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}
          {users.length === 0 && (
            <p className="text-sm text-muted-foreground">No hay usuarios desactivados.</p>
          )}
          {users.map((user) => {
            const isPending = pendingUserId === user.id;
            const isConfirming = confirmingId === user.id;
            return (
              <div key={user.id} className="rounded-lg border p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">{displayName(user)}</p>
                    <p className="text-xs text-muted-foreground">
                      @{user.userName} · {roleLabel(user.role)}
                    </p>
                  </div>
                  {!isConfirming && (
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => onReactivate(user)}
                      >
                        <RotateCcw /> Activar
                      </Button>
                      <DeleteIconButton
                        aria-label={`Borrar ${user.userName}`}
                        disabled={isPending}
                        onClick={() => setConfirmingId(user.id)}
                      />
                    </div>
                  )}
                </div>
                {isConfirming && (
                  <div className="mt-3 rounded-md bg-destructive/10 p-3 text-sm">
                    <p className="font-medium text-destructive">
                      ¿Borrar definitivamente a {displayName(user)}?
                    </p>
                    <p className="mt-1 text-muted-foreground">
                      Se perderán todos los registros asociados a este usuario: días y conteos de
                      existencias, pedidos, envíos, recepciones, incidencias y transferencias,
                      incluidos los que dependen de ellos aunque los haya hecho otra persona. Esta
                      acción no se puede deshacer.
                    </p>
                    <div className="mt-3 flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={isPending}
                        onClick={() => setConfirmingId(undefined)}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        className="bg-destructive text-white hover:bg-destructive/90"
                        disabled={isPending}
                        onClick={async () => {
                          if (await onDelete(user)) setConfirmingId(undefined);
                        }}
                      >
                        {isPending ? "Borrando…" : "Borrar definitivamente"}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function roleLabel(role: string) {
  if (role === "manager") return "Gerente";
  if (role === "admin") return "Administrador";
  return "Super admin";
}
