import Link from "next/link";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import mongoose from "mongoose";
import { dashPage } from "@/lib/portal";
import { hasPermission } from "@/lib/permissions";
import { connectDB } from "@/lib/db";
import { Category, Product } from "@/models/catalog";
import { getCategoryTree, type CategoryNode } from "@/services/catalog";
import { categoryOptions } from "@/services/admin-options";
import { PageHeader, Card, LinkButton, sp1 } from "@/components/dashboard/ui";
import { CategoryForm } from "@/components/dashboard/catalog-forms";
import { ActionButton } from "@/components/shared/confirm-action";
import { StatusBadge } from "@/components/shared/misc";
import { moveCategoryAction, deleteCategoryAction, toggleCategoryPublishAction } from "@/actions/admin/catalog";

export const metadata = { title: "Categories" };

export default async function CategoriesPage({ params, searchParams }: PageProps<"/[portal]/categories">) {
  const { base, staff } = await dashPage(params, "categories");
  const sp = await searchParams;
  const edit = sp1(sp, "edit");
  await connectDB();
  const [tree, options, counts, all] = await Promise.all([
    getCategoryTree(true),
    categoryOptions(),
    Product.aggregate([{ $unwind: "$categoryPath" }, { $group: { _id: "$categoryPath", n: { $sum: 1 } } }]),
    Category.find().lean(),
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.n as number]));
  const pubMap = new Map(all.map((c) => [String(c._id), c.isPublished]));
  const editing = edit && mongoose.isValidObjectId(edit) ? all.find((c) => String(c._id) === edit) : null;
  const canCreate = hasPermission(staff, "categories", "create");
  const canEdit = hasPermission(staff, "categories", "edit");
  const showForm = (edit === "new" && canCreate) || (editing && canEdit);

  const Row = ({ n, depth }: { n: CategoryNode; depth: number }) => (
    <>
      <li className="flex flex-wrap items-center gap-2 border-b py-2.5 last:border-0" style={{ paddingLeft: depth * 24 }}>
        <span className="flex-1 font-medium text-navy">
          {depth > 0 && <span className="text-muted-foreground">↳ </span>}
          {n.name} <span className="text-xs font-normal text-muted-foreground">/{n.slug} · {countMap.get(n.id) ?? 0} products</span>
        </span>
        <StatusBadge status={pubMap.get(n.id) ? "published" : "draft"} />
        {canEdit && (
          <>
            <ActionButton size="icon-xs" variant="ghost" action={moveCategoryAction.bind(null, n.id, "up")}><ArrowUp className="size-3.5" /></ActionButton>
            <ActionButton size="icon-xs" variant="ghost" action={moveCategoryAction.bind(null, n.id, "down")}><ArrowDown className="size-3.5" /></ActionButton>
            <Link href={`${base}/categories?edit=${n.id}`} className="rounded px-2 py-1 text-xs ring-1 ring-navy/15 hover:bg-surface">Edit</Link>
          </>
        )}
        {pubMap.get(n.id)
          ? hasPermission(staff, "categories", "unpublish") && <ActionButton size="xs" action={toggleCategoryPublishAction.bind(null, n.id, false)}>Unpublish</ActionButton>
          : hasPermission(staff, "categories", "publish") && <ActionButton size="xs" action={toggleCategoryPublishAction.bind(null, n.id, true)}>Publish</ActionButton>}
        {hasPermission(staff, "categories", "delete") && (
          <ActionButton size="xs" variant="ghost" className="text-rose-600" action={deleteCategoryAction.bind(null, n.id)} confirm={`Delete "${n.name}"?`} destructive confirmLabel="Delete">
            Delete
          </ActionButton>
        )}
      </li>
      {n.children.map((c) => (
        <Row key={c.id} n={c} depth={depth + 1} />
      ))}
    </>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Categories" description="Unlimited parent categories and subcategories. Reorder with the arrows." actions={canCreate && <LinkButton href={`${base}/categories?edit=new`}><Plus className="size-4" /> New category</LinkButton>} />
      {showForm && (
        <Card title={editing ? `Edit ${editing.name}` : "New category"} actions={<Link href={`${base}/categories`} className="text-sm text-muted-foreground">Close</Link>}>
          <CategoryForm
            parents={options}
            initial={editing ? { id: String(editing._id), name: editing.name, slug: editing.slug, parent: editing.parent ? String(editing.parent) : "", description: editing.description ?? "", image: editing.image ?? "", order: editing.order ?? 0, isPublished: editing.isPublished, isFeatured: editing.isFeatured } : undefined}
          />
        </Card>
      )}
      <Card>
        {tree.length ? (
          <ul>{tree.map((n) => <Row key={n.id} n={n} depth={0} />)}</ul>
        ) : (
          <p className="text-sm text-muted-foreground">No categories yet.</p>
        )}
      </Card>
    </div>
  );
}
