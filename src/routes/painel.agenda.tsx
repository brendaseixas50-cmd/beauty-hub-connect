import { createFileRoute, Link } from "@tanstack/react-router";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Suspense } from "react";
import { rangeForView, todayInput, type AgendaView } from "@/modules/mvp/loading";
import { useServerFn } from "@tanstack/react-start";
import { CalendarPlus, CheckCircle2, MessageCircle, Pencil, XCircle } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { DeleteButton, EmptyState, ManagementLoadError, PageHeader, SearchField } from "@/components/mvp-page";
import { formatarTelefone, linkWhatsapp } from "@/lib/telefone";
import { CompactAppointmentRow } from "@/components/agenda/compact-appointment-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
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
import {
  brl,
  formatDateTime,
  type Appointment,
  type Client,
  type Professional,
  type Service,
} from "@/modules/mvp/domain";
import {
  deleteAppointment,
  getAgenda,
  getAgendaClients,
  saveAppointment,
  setAppointmentOutcome,
} from "@/modules/mvp/server";
import { useMvpAction } from "@/modules/mvp/use-action";
import { LuviContextBridge } from "@/modules/luvi-core/context";

export const Route = createFileRoute("/painel/agenda")({
  staleTime: 60_000,
  validateSearch: zodValidator(z.object({
    view: fallback(z.string(), "day").optional(),
    anchor: fallback(z.string(), "").optional(),
    from: fallback(z.string(), "").optional(),
    to: fallback(z.string(), "").optional(),
  })),
  loaderDeps: ({ search }) => selectedRange(search),
  loader: ({ deps }) => getAgenda({ data: deps }),
  pendingComponent: () => <p role="status" className="p-6 text-muted-foreground">Carregando agenda…</p>,
  errorComponent: ManagementLoadError,
  notFoundComponent: () => <EmptyState title="Agenda não encontrada" description="Volte ao painel da empresa." />, 
  head: () => ({ meta: [{ title: "Agenda — Beauty Hub Connect" }, { name: "description", content: "Agenda da empresa com atendimentos, filtros por período e comandas." }, { property: "og:title", content: "Agenda — Beauty Hub Connect" }, { property: "og:description", content: "Agenda da empresa com atendimentos, filtros por período e comandas." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AgendaPage,
});

function AgendaPage() {
  const data = Route.useLoaderData();
  const remove = useServerFn(deleteAppointment);
  const setOutcome = useServerFn(setAppointmentOutcome);
  const action = useMvpAction();
  const [search, setSearch] = useState("");
  const [professional, setProfessional] = useState("all");
  const [status, setStatus] = useState("all");
  const params = Route.useSearch();
  const navigate = Route.useNavigate();
  const view = safeView(params.view);
  const anchor = safeDate(params.anchor, todayInput());
  const from = safeDate(params.from, todayInput());
  const to = safeDate(params.to, addDaysInput(30));
  const range = selectedRange(params);
  const setView = (value: AgendaView) => void navigate({ search: (prev) => ({ ...prev, view: value }) });
  const setAnchor = (value: string) => void navigate({ search: (prev) => ({ ...prev, anchor: value }) });
  const setFrom = (value: string) => void navigate({ search: (prev) => ({ ...prev, from: value }) });
  const setTo = (value: string) => void navigate({ search: (prev) => ({ ...prev, to: value }) });
  const [editing, setEditing] = useState<Appointment | null>();
  const canCreate =
    data.clientCount > 0 && data.services.length > 0 && data.professionals.length > 0;
  const term = search.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      data.appointments.filter((appointment) => {
        const date = appointment.starts_at.slice(0, 10);
        const matchesText =
          !term ||
          [
            appointment.clients?.name,
            appointment.services?.name,
            appointment.professionals?.name,
          ].some((value) => value?.toLowerCase().includes(term));
        return (
          matchesText &&
          date >= range.from &&
          date <= range.to &&
          (professional === "all" || appointment.professional_id === professional) &&
          (status === "all" || appointment.status === status)
        );
      }),
    [data.appointments, professional, range.from, range.to, status, term],
  );

  return (
    <div>
      <LuviContextBridge facts={{ appointmentsToday: data.appointments.length }} />
      <PageHeader
        eyebrow="Agenda operacional"
        title="Agendamentos"
        description="Crie, edite, filtre e acompanhe todos os atendimentos."
        action={
          <Button className="rounded-full" disabled={!canCreate} onClick={() => setEditing(null)}>
            <CalendarPlus className="h-4 w-4" /> Novo agendamento
          </Button>
        }
      />

      {!canCreate ? (
        <Card className="mt-6 p-5 text-sm text-muted-foreground">
          Para criar um agendamento, cadastre ao menos um{" "}
          <Link className="text-primary underline" to="/painel/clientes">
            cliente
          </Link>
          , um{" "}
          <Link className="text-primary underline" to="/painel/servicos">
            serviço
          </Link>{" "}
          e um{" "}
          <Link className="text-primary underline" to="/painel/profissionais">
            profissional
          </Link>
          .
        </Card>
      ) : null}

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1 rounded-full border p-1">
          {agendaViews.map((item) => (
            <Button
              key={item.value}
              type="button"
              size="sm"
              variant={view === item.value ? "default" : "ghost"}
              className="rounded-full"
              onClick={() => setView(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        {view !== "range" ? (
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAnchor(shiftAnchor(anchor, view, -1))}
            >
              Anterior
            </Button>
            <Input
              type="date"
              aria-label="Data da agenda"
              className="w-auto"
              value={anchor}
              onChange={(event) => setAnchor(event.target.value || todayInput())}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAnchor(shiftAnchor(anchor, view, 1))}
            >
              Próximo
            </Button>
          </div>
        ) : null}
        <span className="text-sm text-muted-foreground">
          {formatRange(range)} · {filtered.length} atendimento(s)
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <div className="xl:col-span-2">
          <SearchField
            value={search}
            onChange={setSearch}
            placeholder="Buscar cliente, serviço ou profissional"
          />
        </div>
        {view === "range" ? (
          <>
            <Filter label="De">
              <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} />
            </Filter>
            <Filter label="Até">
              <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} />
            </Filter>
          </>
        ) : null}
        <Filter label="Profissional">
          <select
            value={professional}
            onChange={(event) => setProfessional(event.target.value)}
            className="h-10 rounded-md border bg-background px-3 text-sm"
          >
            <option value="all">Todos</option>
            {data.professionals.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="Status">
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="h-10 rounded-md border bg-background px-3 text-sm"
          >
            <option value="all">Todos</option>
            {statuses.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </Filter>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Nenhum agendamento encontrado"
          description="Altere os filtros ou crie um novo atendimento."
        />
      ) : (
        <div className="mt-6 grid gap-3">
          {filtered.map((appointment) => (
            <CompactAppointmentRow
              key={appointment.id}
              time={new Date(appointment.starts_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
              clientName={appointment.clients?.name ?? "Cliente"}
              summary={appointment.services?.name ?? "Serviço"}
              status={statusLabel(appointment.status)}
              cancelled={appointment.status === "cancelled"}
            >
              <p className="text-sm text-muted-foreground">
                {formatDateTime(appointment.starts_at)} · {appointment.professionals?.name ?? "Profissional"}
              </p>
              <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span>Valor: {brl(appointment.price_cents)}</span>
                <span>
                  Término:{" "}
                  {new Date(appointment.ends_at).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
                {linkWhatsapp(appointment.clients?.phone) ? (
                  <a
                    className="inline-flex items-center gap-1 underline"
                    href={linkWhatsapp(appointment.clients?.phone) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    title="Abrir conversa no WhatsApp"
                  >
                    <MessageCircle className="h-4 w-4" />
                    {formatarTelefone(appointment.clients?.phone)}
                  </a>
                ) : null}
              </div>

              {appointment.notes ? (
                <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
                  {appointment.notes}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {appointment.status === "scheduled" || appointment.status === "confirmed" ? (
                  <>
                    <OutcomeButton
                      title="Finalizar atendimento?"
                      description={`O serviço de ${appointment.clients?.name ?? "Cliente"} será concluído e a comissão será lançada para ${appointment.professionals?.name ?? "o profissional responsável"}.`}
                      confirmLabel="Sim, finalizar"
                      pending={action.pending}
                      onConfirm={() =>
                        void action.run(
                          () => setOutcome({ data: { id: appointment.id, status: "completed" } }),
                          "Atendimento finalizado e comissão lançada.",
                        )
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" /> Finalizar
                    </OutcomeButton>
                    <OutcomeButton
                      title="Cancelar atendimento?"
                      description="O atendimento será marcado como cancelado e não gerará comissão."
                      confirmLabel="Sim, cancelar"
                      variant="outline"
                      pending={action.pending}
                      onConfirm={() =>
                        void action.run(
                          () => setOutcome({ data: { id: appointment.id, status: "cancelled" } }),
                          "Atendimento cancelado.",
                        )
                      }
                    >
                      <XCircle className="h-4 w-4" /> Cancelar
                    </OutcomeButton>
                  </>
                ) : null}
                <Button variant="outline" size="sm" onClick={() => setEditing(appointment)}>
                  <Pencil className="h-4 w-4" /> Editar
                </Button>
                <DeleteButton
                  label="o agendamento"
                  pending={action.pending}
                  onConfirm={() =>
                    void action.run(
                      () => remove({ data: { id: appointment.id } }),
                      "Agendamento excluído.",
                    )
                  }
                />
              </div>
            </CompactAppointmentRow>
          ))}
        </div>
      )}

      {editing !== undefined ? (
        <Suspense fallback={<p role="status">Carregando clientes…</p>}>
        <AppointmentWithClients
          appointment={editing}
          services={data.services}
          professionals={data.professionals}
          onClose={() => setEditing(undefined)}
        />
        </Suspense>
      ) : null}
    </div>
  );
}

function OutcomeButton({
  title,
  description,
  confirmLabel,
  variant = "default",
  pending,
  onConfirm,
  children,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  variant?: "default" | "outline";
  pending: boolean;
  onConfirm: () => void;
  children: React.ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" size="sm" variant={variant} disabled={pending}>
          {children}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Voltar</AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AppointmentDialog({
  appointment,
  clients,
  services,
  professionals,
  onClose,
}: {
  appointment: Appointment | null;
  clients: Client[];
  services: Service[];
  professionals: Professional[];
  onClose: () => void;
}) {
  const save = useServerFn(saveAppointment);
  const action = useMvpAction();
  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const startsAt = new Date(String(form.get("startsAt"))).toISOString();
    const ok = await action.run(
      () =>
        save({
          data: {
            id: appointment?.id,
            clientId: String(form.get("clientId")),
            serviceId: String(form.get("serviceId")),
            professionalId: String(form.get("professionalId")),
            startsAt,
            status: String(form.get("status")) as
              "scheduled" | "confirmed" | "completed" | "cancelled" | "no_show",
            notes: String(form.get("notes")),
          },
        }),
      appointment ? "Agendamento atualizado." : "Agendamento criado.",
    );
    if (ok) onClose();
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{appointment ? "Editar agendamento" : "Novo agendamento"}</DialogTitle>
          <DialogDescription>
            O sistema bloqueia conflitos de horário para o mesmo profissional.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="grid gap-4">
          <SelectField label="Cliente" name="clientId" defaultValue={appointment?.client_id}>
            {clients.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          <SelectField label="Serviço" name="serviceId" defaultValue={appointment?.service_id}>
            {services.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.duration_minutes} min · {brl(item.price_cents)}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Profissional"
            name="professionalId"
            defaultValue={appointment?.professional_id}
          >
            {professionals.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-2">
            <Label htmlFor="startsAt">Data e hora</Label>
            <Input
              id="startsAt"
              name="startsAt"
              type="datetime-local"
              defaultValue={appointment ? toLocalInput(appointment.starts_at) : defaultStart()}
              required
            />
          </div>
          <SelectField
            label="Status"
            name="status"
            defaultValue={appointment?.status ?? "scheduled"}
          >
            {statuses.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </SelectField>
          <div className="grid gap-2">
            <Label htmlFor="notes">Observações</Label>
            <Textarea id="notes" name="notes" defaultValue={appointment?.notes ?? ""} />
          </div>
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

function safeView(value?: string): AgendaView {
  return value === "week" || value === "month" || value === "range" ? value : "day";
}
function safeDate(value: string | undefined, fallback: string) {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : fallback;
}
function selectedRange(params: { view?: string | undefined; anchor?: string | undefined; from?: string | undefined; to?: string | undefined }) {
  const view = safeView(params.view);
  if (view !== "range") return rangeForView(view, safeDate(params.anchor, todayInput()));
  const from = safeDate(params.from, todayInput());
  const to = safeDate(params.to, addDaysInput(30));
  return { from, to: to < from ? from : to };
}
function AppointmentWithClients(props: Omit<React.ComponentProps<typeof AppointmentDialog>, "clients">) {
  const { session } = Route.useRouteContext();
  const { data } = useSuspenseQuery({
    queryKey: ["agenda-clients", session.user.id, session.user.tenantId],
    queryFn: () => getAgendaClients(), staleTime: 30_000,
  });
  return <AppointmentDialog {...props} clients={data} />;
}
const agendaViews = [
  { value: "day", label: "Dia" },
  { value: "week", label: "Semana" },
  { value: "month", label: "Mês" },
  { value: "range", label: "Período" },
] as const satisfies readonly { value: AgendaView; label: string }[];

function toKey(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

function shiftAnchor(anchor: string, view: AgendaView, direction: 1 | -1) {
  const base = new Date(`${anchor}T12:00:00`);
  if (view === "day") base.setDate(base.getDate() + direction);
  else if (view === "week") base.setDate(base.getDate() + 7 * direction);
  else base.setMonth(base.getMonth() + direction);
  return toKey(base);
}

function formatRange({ from, to }: { from: string; to: string }) {
  const label = (value: string) =>
    new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  return from === to ? label(from) : `${label(from)} — ${label(to)}`;
}

const statuses = [
  { value: "scheduled", label: "Agendado" },
  { value: "confirmed", label: "Confirmado" },
  { value: "completed", label: "Concluído" },
  { value: "cancelled", label: "Cancelado" },
  { value: "no_show", label: "Faltou" },
] as const;
function statusLabel(status: string) {
  return statuses.find((item) => item.value === status)?.label ?? status;
}
function Filter({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
function SelectField({
  label,
  name,
  defaultValue,
  children,
}: {
  label: string;
  name: string;
  defaultValue?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={name}>{label}</Label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue}
        className="h-10 rounded-md border bg-background px-3 text-sm"
        required
      >
        {children}
      </select>
    </div>
  );
}
function addDaysInput(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}
function defaultStart() {
  const date = new Date();
  date.setMinutes(Math.ceil(date.getMinutes() / 30) * 30, 0, 0);
  return toLocalInput(date.toISOString());
}
function toLocalInput(value: string) {
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}
