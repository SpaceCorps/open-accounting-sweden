import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectTriggerEndActions,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  type DataTableColumn,
  type DataTableRowAction,
} from "@spacecorps/components/ui";
import { Check, Eye, FileText, Pencil, Plus, Trash2, Undo2 } from "lucide-react";
import { useEffect, useState } from "react";
import { api, openInvoicePage, type Customer, type Invoice, type Me, type Project } from "../api";
import { useData } from "../hooks";
import {
  ConfirmDialog,
  EmptyNote,
  Field,
  Kpi,
  PageHeader,
  Section,
  TextField,
  notifyError,
  notifyOk,
  prioritize,
  phoneLabel,
} from "../kit";
import { amount, money } from "../format";

/** Add a customer, or change one when `editing` is set. */
function CustomerDialog({
  open,
  editing,
  onOpenChange,
  onDone,
}: {
  open: boolean;
  editing: Customer | null;
  onOpenChange: (o: boolean) => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [org, setOrg] = useState("");
  const [vat, setVat] = useState("");
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? "");
    setAddress(editing?.address.replace(/\n/g, ", ") ?? "");
    setOrg(editing?.org_number ?? "");
    setVat(editing?.vat_number ?? "");
    setEmail(editing?.email ?? "");
  }, [open, editing]);
  async function save() {
    const body = {
      name,
      address: address.replace(/, */g, "\n"),
      org_number: org,
      vat_number: vat,
      email,
    };
    try {
      if (editing) {
        await api(`/customers/${editing.id}`, { method: "PATCH", body });
        notifyOk("Customer saved", "Issued invoices keep the details they were issued with.");
      } else {
        await api("/customers", { method: "POST", body });
        notifyOk("Customer added", name);
      }
      onOpenChange(false);
      onDone();
    } catch (e) {
      notifyError(e);
    }
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit customer" : "New customer"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Draft invoices use the new details. Issued invoices keep the details they were issued with."
              : "Customers in Sweden only for now. The address is required to issue an invoice."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="oas-dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogBody>
            <div className="oas-form">
              <TextField label="Name" value={name} onChange={setName} />
              <TextField
                label="Address"
                value={address}
                onChange={setAddress}
                hint="Street, postcode and city, separated by commas"
              />
              <TextField label="Organisation number" value={org} onChange={setOrg} />
              <TextField label="VAT number" value={vat} onChange={setVat} />
              <TextField label="Email" value={email} onChange={setEmail} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={!name.trim()} type="submit">
              {editing ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewInvoice({
  open,
  onOpenChange,
  customers,
  projects,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  customers: Customer[];
  projects: Project[];
  onDone: () => void;
}) {
  const [mode, setMode] = useState("time");
  const [customer, setCustomer] = useState("");
  const [project, setProject] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [vat, setVat] = useState("25");
  const [dueDays, setDueDays] = useState("30");
  const [ourRef, setOurRef] = useState("");
  const [yourRef, setYourRef] = useState("");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const priced = projects.filter((p) => !p.archived && p.rate_type !== "none");
  const selected = priced.find((p) => p.name === project);
  const fixedHint =
    from && to
      ? `Fixed fee, billed once for ${from} to ${to}, with or without logged time. The same period cannot be billed twice.`
      : "Fixed fee: choose From and To, the period the fee covers. It is billed once, with or without logged time.";

  async function save() {
    try {
      const common = {
        customer_id: Number(customer),
        vat_rate: Number(vat),
        due_days: Number(dueDays),
        our_reference: ourRef,
        your_reference: yourRef,
      };
      if (mode === "time") {
        await api("/invoices/from-time", {
          method: "POST",
          body: {
            ...common,
            project,
            from: from || null,
            to: to || null,
            description: description.trim() || null,
          },
        });
      } else {
        await api("/invoices", {
          method: "POST",
          body: {
            ...common,
            lines: [{ description, quantity, unit: "st", unit_price: unitPrice }],
          },
        });
      }
      notifyOk("Draft invoice created", "Review it, then issue it to give it a number.");
      onOpenChange(false);
      onDone();
    } catch (e) {
      notifyError(e);
    }
  }

  const needsPeriod = selected?.rate_type === "fixed" && !(from && to);
  const ready =
    customer &&
    (mode === "time" ? project && !needsPeriod : description.trim() && unitPrice.trim());
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New invoice</DialogTitle>
          <DialogDescription>
            It stays a draft until you issue it. Tracked hours already on an invoice are never
            billed twice.
          </DialogDescription>
        </DialogHeader>
        <form
          className="oas-dialog-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <DialogBody>
            <div className="oas-form">
              <Field label="Customer">
                <Select value={customer} onValueChange={setCustomer}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose a customer" />
                    <SelectTriggerEndActions className="pl-2 pr-0" />
                  </SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Tabs value={mode} onValueChange={setMode}>
                <TabsList>
                  <TabsTrigger value="time">From tracked time</TabsTrigger>
                  <TabsTrigger value="manual">One line</TabsTrigger>
                </TabsList>
                <TabsContent value="time">
                  <div className="oas-form" style={{ marginTop: ".75rem" }}>
                    <Field
                      label="Project"
                      hint={
                        selected?.rate_type === "fixed"
                          ? fixedHint
                          : "Hourly projects bill logged hours. A fixed fee can be billed without logged time."
                      }
                    >
                      <Select value={project} onValueChange={setProject}>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose a project" />
                          <SelectTriggerEndActions className="pl-2 pr-0" />
                        </SelectTrigger>
                        <SelectContent>
                          {priced.map((p) => (
                            <SelectItem key={p.id} value={p.name}>
                              {p.name}, {money(p.rate, p.currency)}
                              {p.rate_type === "hourly" ? " / h" : " fixed"}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <div className="oas-form-row">
                      <TextField label="From" type="date" value={from} onChange={setFrom} />
                      <TextField label="To" type="date" value={to} onChange={setTo} />
                    </div>
                    <TextField
                      label="Line text (optional)"
                      hint="Hours are billed rounded up to whole hours. Leave empty for the default Swedish text."
                      value={description}
                      onChange={setDescription}
                    />
                  </div>
                </TabsContent>
                <TabsContent value="manual">
                  <div className="oas-form" style={{ marginTop: ".75rem" }}>
                    <TextField label="Description" value={description} onChange={setDescription} />
                    <div className="oas-form-row">
                      <TextField label="Quantity" value={quantity} onChange={setQuantity} />
                      <TextField
                        label="Unit price (SEK, excl. VAT)"
                        value={unitPrice}
                        onChange={setUnitPrice}
                      />
                    </div>
                  </div>
                </TabsContent>
              </Tabs>
              <div className="oas-form-row">
                <Field label="VAT">
                  <Select value={vat} onValueChange={setVat}>
                    <SelectTrigger>
                      <SelectValue />
                      <SelectTriggerEndActions className="pl-2 pr-0" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="25">25%</SelectItem>
                      <SelectItem value="12">12%</SelectItem>
                      <SelectItem value="6">6%</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <TextField label="Days until due" value={dueDays} onChange={setDueDays} />
              </div>
              <div className="oas-form-row">
                <TextField
                  label="Our reference"
                  value={ourRef}
                  onChange={setOurRef}
                  hint="Your contact, printed as Vår referens"
                />
                <TextField
                  label="Their reference"
                  value={yourRef}
                  onChange={setYourRef}
                  hint="The customer's contact, printed as Er referens"
                />
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button disabled={!ready} type="submit">
              Create draft
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ViewInvoice({
  invoice,
  onClose,
  onChanged,
}: {
  invoice: Invoice | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("");
  const [printLang, setPrintLang] = useState<"sv" | "en">("sv");
  const draft = invoice?.status === "draft";
  const cols: DataTableColumn<Invoice["lines"][number]>[] = [
    { name: "description", header: "Description", wrapText: true },
    { name: "quantity", header: "Qty", align: "Right", accessor: (l) => `${l.quantity} ${l.unit}` },
    { name: "unit_price", header: "Unit price", align: "Right" },
    { name: "net", header: "Amount", align: "Right" },
  ];
  const rowActions = (): DataTableRowAction<Invoice["lines"][number]>[] =>
    draft && invoice && invoice.lines.length > 1
      ? [
          {
            tag: "remove",
            label: "Remove",
            icon: <Trash2 aria-hidden="true" />,
            tooltip: "Remove this line",
            variant: "destructive" as const,
          },
        ]
      : [];
  async function addLine() {
    if (!invoice) return;
    try {
      await api(`/invoices/${invoice.id}/lines`, {
        method: "POST",
        body: { description, quantity, unit: "st", unit_price: unitPrice },
      });
      setDescription("");
      setQuantity("1");
      setUnitPrice("");
      notifyOk("Line added", description);
      onChanged();
    } catch (e) {
      notifyError(e);
    }
  }
  async function removeLine(lineId: number) {
    if (!invoice) return;
    try {
      await api(`/invoices/${invoice.id}/lines/${lineId}/delete`, { method: "POST" });
      onChanged();
    } catch (e) {
      notifyError(e);
    }
  }
  return (
    <Dialog open={invoice !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent style={{ maxWidth: 760 }}>
        {invoice ? (
          <>
            <DialogHeader>
              <DialogTitle>
                {invoice.label ?? "Draft invoice"} for {invoice.customer.name}
              </DialogTitle>
              <DialogDescription>
                Issued {invoice.issue_date}, due {invoice.due_date}. Net{" "}
                {money(invoice.totals.net, invoice.currency)}, VAT {invoice.vat_rate}%:{" "}
                {money(invoice.totals.vat, invoice.currency)}. Total{" "}
                {money(invoice.totals.gross, invoice.currency)}.
              </DialogDescription>
            </DialogHeader>
            <DialogBody>
              <DataTable
                columns={cols}
                rows={invoice.lines}
                getRowId={(l) => String(l.id)}
                paginated={false}
                rowActions={rowActions}
                onRowAction={({ row }) => void removeLine(row.id)}
              />
              {draft ? (
                <form
                  className="oas-form"
                  style={{ marginTop: "1rem" }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addLine();
                  }}
                >
                  <TextField
                    label="Add a fixed cost"
                    value={description}
                    onChange={setDescription}
                    hint="For example hosting, a licence or travel."
                  />
                  <div className="oas-form-row">
                    <TextField label="Quantity" value={quantity} onChange={setQuantity} />
                    <TextField
                      label="Unit price (SEK, excl. VAT)"
                      value={unitPrice}
                      onChange={setUnitPrice}
                    />
                  </div>
                  <div>
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={!description.trim() || !unitPrice.trim()}
                    >
                      <Plus /> Add line
                    </Button>
                  </div>
                </form>
              ) : null}
            </DialogBody>
            <DialogFooter>
              <Select value={printLang} onValueChange={(v) => setPrintLang(v as "sv" | "en")}>
                <SelectTrigger aria-label="Invoice language" style={{ width: "9rem" }}>
                  <SelectValue />
                  <SelectTriggerEndActions className="pl-2 pr-0" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sv">Svenska</SelectItem>
                  <SelectItem value="en">English</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="outline"
                onClick={() => void openInvoicePage(invoice.id, printLang).catch(notifyError)}
              >
                <FileText /> Open printable invoice
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

export function InvoicesPage({ me }: { me: Me }) {
  const invoices = useData<{ invoices: Invoice[] }>("/invoices");
  const customers = useData<{ customers: Customer[] }>("/customers");
  const projects = useData<{ projects: Project[] }>("/projects");
  const [newInvoice, setNewInvoice] = useState(false);
  const [newCustomer, setNewCustomer] = useState(false);
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null);
  const [deleteCustomer, setDeleteCustomer] = useState<Customer | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [confirm, setConfirm] = useState<{
    inv: Invoice;
    what: "issue" | "delete" | "credit";
  } | null>(null);

  const reload = () => {
    invoices.reload();
    customers.reload();
    projects.reload();
  };
  const list = invoices.data?.invoices ?? [];
  const viewing = list.find((i) => i.id === viewingId) ?? null;

  async function act(inv: Invoice, what: "issue" | "delete" | "credit") {
    setConfirm(null);
    try {
      const res = await api<{ invoice: Invoice }>(`/invoices/${inv.id}/${what}`, {
        method: "POST",
      });
      if (what === "issue")
        notifyOk(
          `Issued ${res.invoice.label}`,
          "A draft voucher was proposed in the ledger. Approve it there.",
        );
      else if (what === "credit")
        notifyOk("Credit note drafted", "Issue it to reverse the invoice and free its hours.");
      else notifyOk("Draft deleted");
      reload();
    } catch (e) {
      notifyError(e);
    }
  }

  const columns: DataTableColumn<Invoice>[] = [
    {
      name: "label",
      header: "No",
      width: "90px",
      accessor: (i) => i.number ?? 1e9,
      // A draft has no number until it is issued; the status column already says draft.
      cell: (_, i) => i.label ?? <span className="oas-muted">—</span>,
    },
    {
      name: "customer",
      header: phoneLabel("Customer", "Client"),
      accessor: (i) => i.customer.name,
    },
    { name: "issue_date", header: "Date", width: "120px" },
    { name: "due_date", header: "Due", width: "120px" },
    {
      name: "net",
      // Invoices are in SEK only, so the currency sits in the header and the column stays narrow.
      header: "Net (kr)",
      help: "Amount excluding VAT",
      align: "Right",
      accessor: (i) => parseFloat(i.totals.net),
      cell: (_, i) =>
        i.currency === "SEK" ? amount(i.totals.net) : money(i.totals.net, i.currency),
    },
    {
      name: "status",
      header: "Status",
      cell: (v) => <Badge variant={v === "issued" ? "success" : "info"}>{v as string}</Badge>,
    },
  ];
  const actions = (i: Invoice): DataTableRowAction<Invoice>[] => [
    { tag: "view", label: "View", icon: <Eye aria-hidden="true" />, tooltip: "View lines" },
    ...(i.status === "draft" && me.can_approve
      ? [
          {
            tag: "issue",
            label: "Issue",
            icon: <Check aria-hidden="true" />,
            tooltip: "Number it, lock it and propose the ledger voucher",
          },
          {
            tag: "delete",
            label: "Delete",
            icon: <Trash2 aria-hidden="true" />,
            tooltip: "Delete draft",
            variant: "destructive" as const,
          },
        ]
      : []),
    ...(i.status === "issued" && me.can_approve && !i.credit_of && !i.credited_by
      ? [
          {
            tag: "credit",
            label: "Credit",
            icon: <Undo2 aria-hidden="true" />,
            tooltip: "Draft a credit note that reverses this invoice",
          },
        ]
      : []),
  ];
  async function removeCustomer(c: Customer) {
    setDeleteCustomer(null);
    try {
      await api(`/customers/${c.id}`, { method: "DELETE" });
      notifyOk("Customer deleted", c.name);
      reload();
    } catch (e) {
      notifyError(e);
    }
  }
  // A customer on any invoice, draft or issued, stays.
  const invoiced = new Set(list.map((i) => i.customer.id));
  const custActions = (c: Customer): DataTableRowAction<Customer>[] => [
    { tag: "edit", label: "Edit", icon: <Pencil aria-hidden="true" />, tooltip: "Edit customer" },
    {
      tag: "delete",
      label: "Delete",
      icon: <Trash2 aria-hidden="true" />,
      tooltip: invoiced.has(c.id) ? "On an invoice, so it cannot be deleted" : "Delete customer",
      variant: "destructive",
      disabled: invoiced.has(c.id),
    },
  ];
  const custColumns: DataTableColumn<Customer>[] = [
    { name: "name", header: "Name" },
    { name: "org_number", header: "Org no" },
    {
      name: "address",
      header: "Address",
      accessor: (c) => c.address.replace(/\n/g, ", "),
      wrapText: true,
    },
    { name: "email", header: "Email" },
  ];

  return (
    <>
      <PageHeader
        title="Invoices"
        description="Bill tracked hours or a single line. Issuing numbers the invoice and proposes the ledger voucher."
        actions={
          <>
            <Button variant="outline" onClick={() => setNewCustomer(true)}>
              <Plus /> Customer
            </Button>
            <Button onClick={() => setNewInvoice(true)}>
              <Plus /> New invoice
            </Button>
          </>
        }
      />
      <div className="oas-kpis oas-kpis-3">
        <Kpi label="Drafts" value={list.filter((i) => i.status === "draft").length} />
        <Kpi label="Issued" value={list.filter((i) => i.status === "issued").length} />
        <Kpi label="Customers" value={customers.data?.customers.length ?? 0} />
      </div>
      <Tabs defaultValue="invoices">
        <TabsList>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="customers">Customers</TabsTrigger>
        </TabsList>
        <TabsContent value="invoices">
          <Section
            title="Invoices"
            description="Issuing needs your company address (Settings) and the customer's address."
          >
            {list.length === 0 ? (
              <EmptyNote>
                No invoices yet. Add a customer, then create one from tracked time.
              </EmptyNote>
            ) : (
              <DataTable
                columns={prioritize(columns, { status: 1, label: 2, issue_date: 3, due_date: 4 })}
                rows={list}
                getRowId={(i) => String(i.id)}
                getRowLabel={(i) => `${i.label ?? "Draft"} ${i.customer.name}`}
                collapseRowActionsBelow={500}
                rowActions={actions}
                onRowAction={({ tag, row }) =>
                  tag === "view"
                    ? setViewingId(row.id)
                    : setConfirm({ inv: row, what: tag as "issue" | "delete" | "credit" })
                }
                onRowClick={(row) => setViewingId(row.id)}
                defaultSort={{ column: "label", direction: "Descending" }}
                defaultPageSize={25}
                caption="Invoices"
              />
            )}
          </Section>
        </TabsContent>
        <TabsContent value="customers">
          <Section title="Customers">
            {(customers.data?.customers ?? []).length === 0 ? (
              <EmptyNote>No customers yet.</EmptyNote>
            ) : (
              <DataTable
                columns={prioritize(custColumns, { email: 2, org_number: 3, address: 4 })}
                rows={customers.data?.customers ?? []}
                getRowId={(c) => String(c.id)}
                getRowLabel={(c) => c.name}
                collapseRowActionsBelow={500}
                rowActions={custActions}
                onRowAction={({ tag, row }) =>
                  tag === "edit" ? setEditCustomer(row) : setDeleteCustomer(row)
                }
                onRowClick={(row) => setEditCustomer(row)}
                paginated={false}
              />
            )}
          </Section>
        </TabsContent>
      </Tabs>
      <CustomerDialog
        open={newCustomer || editCustomer !== null}
        editing={editCustomer}
        onOpenChange={(o) => {
          if (!o) {
            setNewCustomer(false);
            setEditCustomer(null);
          }
        }}
        onDone={reload}
      />
      <NewInvoice
        open={newInvoice}
        onOpenChange={setNewInvoice}
        customers={customers.data?.customers ?? []}
        projects={projects.data?.projects ?? []}
        onDone={reload}
      />
      <ViewInvoice invoice={viewing} onClose={() => setViewingId(null)} onChanged={reload} />
      <ConfirmDialog
        open={confirm !== null}
        title={
          confirm?.what === "issue"
            ? "Issue this invoice?"
            : confirm?.what === "credit"
              ? "Credit this invoice?"
              : "Delete this draft?"
        }
        description={
          confirm?.what === "issue"
            ? "It gets the next invoice number and can no longer be changed or deleted. A draft voucher is proposed in the ledger."
            : confirm?.what === "credit"
              ? "A draft credit note with the same lines, shown as negative, is created. Issuing it reverses this invoice and frees its hours."
              : "The draft is removed and its tracked hours can be invoiced again."
        }
        confirmLabel={
          confirm?.what === "issue"
            ? "Issue"
            : confirm?.what === "credit"
              ? "Create credit note"
              : "Delete"
        }
        onConfirm={() => confirm && void act(confirm.inv, confirm.what)}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={deleteCustomer !== null}
        title="Delete this customer?"
        description={`${deleteCustomer?.name ?? ""} is on no invoice and is removed for good.`}
        confirmLabel="Delete"
        onConfirm={() => deleteCustomer && void removeCustomer(deleteCustomer)}
        onCancel={() => setDeleteCustomer(null)}
      />
    </>
  );
}
