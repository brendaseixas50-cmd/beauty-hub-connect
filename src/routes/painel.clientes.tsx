import { createFileRoute } from "@tanstack/react-router";
import { infiniteQueryOptions, useSuspenseInfiniteQuery } from "@tanstack/react-query";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, Plus } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

import { DeleteButton, EmptyState, ManagementLoadError, PageHeader, SearchField } from "@/components/mvp-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { Client, MarketingClient } from "@/modules/mvp/domain";
import { deleteClient, listClients, saveClient } from "@/modules/mvp/server";
import { useMvpAction } from "@/modules/mvp/use-action";
import { LuviContextBridge } from "@/modules/luvi-core/context";

function clientsOptions(userId: string, tenantId: string, search: string, status: "all" | "active" | "inactive") {
  return infiniteQueryOptions({
    queryKey: ["management-clients", userId, tenantId, search, status],
    queryFn: ({ pageParam }) => listClients({ data: { search, status, page: pageParam } }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextPage ?? undefined,
    staleTime: 30_000,
  });
}
function safeStatus(value?: string): "all" | "active" | "inactive" {
  return value === "active" || value === "inactive" ? value : "all";
}
export const Route = createFileRoute("/painel/clientes")({
  staleTime: 60_000,
  validateSearch: zodValidator(z.object({
    q: fallback(z.string(), "").optional(),
    status: fallback(z.string(), "all").optional(),
  })),
  loaderDeps: ({ search }) => ({ q: (search.q ?? "").slice(0, 160), status: safeStatus(search.status) }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureInfiniteQueryData(clientsOptions(context.session.user.id, context.session.user.tenantId, deps.q, deps.status));
  },
  pendingComponent: () => <p role="status" className="p-6 text-muted-foreground">Carregando clientes…</p>,
  errorComponent: ManagementLoadError,
  notFoundComponent: () => <EmptyState title="Clientes não encontrados" description="Volte ao painel da empresa." />, 
  head: () => ({ meta: [{ title: "Clientes — Beauty Hub Connect" }, { name: "description", content: "Cadastros de clientes da empresa com busca e histórico de atendimentos." }, { property: "og:title", content: "Clientes — Beauty Hub Connect" }, { property: "og:description", content: "Cadastros de clientes da empresa com busca e histórico de atendimentos." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ClientsPage,
});

function ClientsPage() {
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const { session } = Route.useRouteContext();
  const q = (params.q ?? "").slice(0, 160);
  const status = safeStatus(params.status);
  const { data, fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = useSuspenseInfiniteQuery(clientsOptions(session.user.id, session.user.tenantId, q, status));
  const clients = [...new Map(data.pages.flatMap((page) => page.clients).map((client) => [client.id, client])).values()];
  const filtered = clients;
  const remove = useServerFn(deleteClient);
  const action = useMvpAction();
  const [search, setSearch] = useState(q);
  const [editing, setEditing] = useState<Client | null>();
  useEffect(() => setSearch(q), [q]);
  useEffect(() => {
    if (search === q) return;
    const timer = setTimeout(() => void navigate({ search: (prev) => ({ ...prev, q: search.slice(0, 160) }), replace: true }), 300);
    return () => clearTimeout(timer);
  }, [search, q, navigate]);
  const setStatus = (value: string) => void navigate({ search: (prev) => ({ ...prev, status: safeStatus(value), q: search.slice(0, 160) }) });

  return (
    <div>
      <LuviContextBridge
        facts={{
          clients: data.pages[0]?.total ?? 0,
          clientsMissingContact: data.pages[0]?.missingContact ?? 0,
        }}
      />
      <PageHeader
        eyebrow="Relacionamento"
        title="Clientes"
        description="Cadastre e mantenha os dados dos seus clientes."
        action={
          <Button className="rounded-full" onClick={() => setEditing(null)}>
            <Plus className="h-4 w-4" /> Novo cliente
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <SearchField
          value={search}
          onChange={setSearch}
          placeholder="Buscar por nome, telefone ou e-mail"
        />
        <select
          aria-label="Filtrar clientes"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-10 rounded-md border bg-background px-3 text-sm sm:mb-0"
        >
          <option value="all">Todos</option>
          <option value="active">Ativos</option>
          <option value="inactive">Inativos</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum cliente encontrado"
          description="Cadastre seu primeiro cliente ou altere os filtros."
        />
      ) : (
        <div className="mt-6 grid gap-3 lg:grid-cols-2">
          {filtered.map((client) => (
            <Card key={client.id} className="gap-4 p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-lg font-medium">{client.name}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {client.phone || client.email || "Sem contato informado"}
                  </p>
                </div>
                <Badge variant={client.active ? "secondary" : "outline"}>
                  {client.active ? "Ativo" : "Inativo"}
                </Badge>
              </div>
              <div className="grid gap-1 text-sm text-muted-foreground">
                {client.email ? <p>E-mail: {client.email}</p> : null}
                {client.birth_date ? (
                  <p>
                    Nascimento:{" "}
                    {new Date(client.birth_date + "T12:00:00").toLocaleDateString("pt-BR")}
                  </p>
                ) : null}
                {client.lastAppointmentAt ? (
                  <p>
                    Último atendimento:{" "}
                    {new Date(client.lastAppointmentAt).toLocaleDateString("pt-BR")}
                    {client.lastServiceName ? ` · ${client.lastServiceName}` : ""}
                  </p>
                ) : null}
                <p>Atendimentos concluídos: {client.appointment_count}</p>
                {client.lastProfessionalName ? (
                  <p>Último profissional: {client.lastProfessionalName}</p>
                ) : null}
                <p>Contato: {client.contact_allowed ? "autorizado" : "não autorizado"}</p>
                {client.address ? <p>Endereço: {client.address}</p> : null}
                {client.notes ? <p className="rounded-lg bg-muted p-3">{client.notes}</p> : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditing(client)}>
                  <Pencil className="h-4 w-4" /> Editar
                </Button>
                <DeleteButton
                  label={client.name}
                  pending={action.pending}
                  onConfirm={() =>
                    void action.run(() => remove({ data: { id: client.id } }), "Cliente excluído.")
                  }
                />
              </div>
            </Card>
          ))}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">{clients.length} de {data.pages[0]?.matching ?? 0} cliente(s)</p>
        {hasNextPage ? <Button variant="outline" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
          {isFetchingNextPage ? "Carregando…" : isFetchNextPageError ? "Tentar carregar mais" : "Carregar mais"}
        </Button> : null}
        {isFetchNextPageError ? <p role="alert" className="text-sm">Não foi possível carregar mais clientes. Tente novamente.</p> : null}
      </div>
      {editing !== undefined ? (
        <ClientDialog client={editing} onClose={() => setEditing(undefined)} />
      ) : null}
    </div>
  );
}

function ClientDialog({
  client,
  onClose,
}: {
  client: Client | MarketingClient | null;
  onClose: () => void;
}) {
  const save = useServerFn(saveClient);
  const action = useMvpAction();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const ok = await action.run(
      () =>
        save({
          data: {
            id: client?.id,
            name: String(form.get("name")),
            phone: String(form.get("phone")),
            email: String(form.get("email")),
            birthDate: String(form.get("birthDate")),
            address: String(form.get("address")),
            notes: String(form.get("notes")),
            contactAllowed: form.get("contactAllowed") === "on",
            contactPreference: String(form.get("contactPreference")) as
              "whatsapp" | "phone" | "email" | "none",
            active: form.get("active") === "on",
          },
        }),
      client ? "Cliente atualizado." : "Cliente cadastrado.",
    );
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{client ? "Editar cliente" : "Novo cliente"}</DialogTitle>
          <DialogDescription>Os dados serão salvos na empresa atual.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <Field label="Nome" name="name" defaultValue={client?.name ?? ""} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Telefone" name="phone" defaultValue={client?.phone ?? ""} />
            <Field label="E-mail" name="email" type="email" defaultValue={client?.email ?? ""} />
            <Field
              label="Data de nascimento"
              name="birthDate"
              type="date"
              defaultValue={client?.birth_date ?? ""}
            />
            <Field label="Endereço" name="address" defaultValue={client?.address ?? ""} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="notes">Observações</Label>
            <Textarea id="notes" name="notes" defaultValue={client?.notes ?? ""} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="contactPreference">Preferência de contato</Label>
            <select
              id="contactPreference"
              name="contactPreference"
              defaultValue={client?.contact_preference ?? "whatsapp"}
              className="h-10 rounded-md border bg-background px-3 text-sm"
            >
              <option value="whatsapp">WhatsApp</option>
              <option value="phone">Telefone</option>
              <option value="email">E-mail</option>
              <option value="none">Não contatar</option>
            </select>
          </div>
          <label className="flex items-start gap-2 rounded-lg border p-3 text-sm">
            <input
              name="contactAllowed"
              type="checkbox"
              className="mt-1"
              defaultChecked={client?.contact_allowed ?? false}
            />
            Cliente autorizou receber comunicações e campanhas
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input name="active" type="checkbox" defaultChecked={client?.active ?? true} /> Cliente
            ativo
          </label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={action.pending}>
              {action.pending ? "Salvando…" : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({
  label,
  name,
  ...props
}: { label: string; name: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} {...props} />
    </div>
  );
}
