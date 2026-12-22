"use client";

import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import {
  Plus,
  Search,
  FileText,
  Eye,
  Download,
  Pencil,
  Trash2,
  Upload,
  ChevronUp,
  ChevronDown,
  X,
  CheckCircle2,
  Calendar,
} from "lucide-react";
import {
  FloatingFeedback,
  DeleteConfirmModal,
  ActionIconButton,
  StatusPill,
  ToggleSwitch,
} from "../slides/SlidesUI";
import PdfViewerModal from "@/components/common/PdfViewerModal";
import { getPocketBase, getPocketBaseFileUrl } from "@/lib/pocketbase/client";
import { readAdminCache, writeAdminCache, bustAdminAndPublicCache } from "@/lib/admin-cache";
import { PMPZI_AREAS, formatFileSize, resolvePmpziDokumen } from "@/lib/pmpzi";
import { notifyPmpziUpdated } from "@/hooks/usePmpziRealtime";

const CACHE_KEY = "admin_pmpzi_dokumen_v1";
const COLLECTION = "pmpzi_dokumen";
const MAX_PDF_BYTES = 20 * 1024 * 1024;

function buildEmptyForm() {
  return {
    title: "",
    document_number: "",
    area: PMPZI_AREAS[0],
    year: new Date().getFullYear(),
    description: "",
    is_published: true,
    file: null,
  };
}

export default function PmpziDokumenManager() {
  const initialCacheRef = useRef(undefined);
  if (initialCacheRef.current === undefined) {
    initialCacheRef.current = readAdminCache(CACHE_KEY);
  }
  const initialCached = Array.isArray(initialCacheRef.current) ? initialCacheRef.current : null;

  const [items, setItems] = useState(() => initialCached || []);
  const [loading, setLoading] = useState(() => !(initialCached && initialCached.length > 0));
  const hasItemsRef = useRef(Boolean(initialCached && initialCached.length > 0));
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [searchQuery, setSearchQuery] = useState("");
  const [areaFilter, setAreaFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [openForm, setOpenForm] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(buildEmptyForm);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);
  const [togglingId, setTogglingId] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    hasItemsRef.current = items.length > 0;
  }, [items.length]);

  const fetchItems = useCallback(async () => {
    try {
      if (!hasItemsRef.current) setLoading(true);
      const pb = getPocketBase();
      const records = await pb.collection(COLLECTION).getFullList({
        sort: "sort_order,-created",
        requestKey: null,
      });
      const resolved = (records || []).map(resolvePmpziDokumen).filter(Boolean);
      setItems(resolved);
      writeAdminCache(CACHE_KEY, resolved);
    } catch (err) {
      if (err?.name === "AbortError" || err?.isAbort) return;
      if (!hasItemsRef.current) {
        setError(err?.message || "Gagal memuat dokumen Zona Integritas.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.document_number.toLowerCase().includes(q) ||
        item.area.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q);
      const matchArea = areaFilter === "all" || item.area === areaFilter;
      const matchStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "published"
          ? item.is_published
          : !item.is_published;
      return matchSearch && matchArea && matchStatus;
    });
  }, [items, searchQuery, areaFilter, statusFilter]);

  const publishedCount = items.filter((i) => i.is_published).length;
  const latestYear = items.reduce((max, i) => Math.max(max, Number(i.year) || 0), new Date().getFullYear());

  const handleOpenCreate = () => {
    setEditingItem(null);
    setForm(buildEmptyForm());
    setOpenForm(true);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setForm({
      title: item.title,
      document_number: item.document_number,
      area: item.area || PMPZI_AREAS[0],
      year: item.year || new Date().getFullYear(),
      description: item.description,
      is_published: Boolean(item.is_published),
      file: null,
    });
    setOpenForm(true);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setError("Hanya file PDF (.pdf) yang diperbolehkan.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError("Ukuran file PDF maksimal 20 MB.");
      e.target.value = "";
      return;
    }
    setForm((prev) => ({
      ...prev,
      file,
      title: prev.title || file.name.replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim(),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      setError("Judul dokumen wajib diisi.");
      return;
    }
    if (!editingItem && !form.file) {
      setError("Pilih file PDF dokumen terlebih dahulu.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const pb = getPocketBase();
      const fd = new FormData();
      fd.append("title", form.title.trim());
      fd.append("document_number", form.document_number.trim());
      fd.append("area", form.area || PMPZI_AREAS[0]);
      fd.append("year", String(Number(form.year) || new Date().getFullYear()));
      fd.append("description", form.description.trim());
      fd.append("is_published", String(Boolean(form.is_published)));

      if (!editingItem) {
        fd.append("sort_order", String(items.length + 1));
        fd.append("view_count", "0");
        fd.append("download_count", "0");
      }

      if (form.file) {
        fd.append("document_file", form.file);
        fd.append("file_name", form.file.name);
        fd.append("file_size", String(form.file.size));
      }

      let record = editingItem
        ? await pb.collection(COLLECTION).update(editingItem.id, fd)
        : await pb.collection(COLLECTION).create(fd);

      if (record?.document_file && (form.file || !record.file_url)) {
        const publicUrl = getPocketBaseFileUrl(record, record.document_file);
        if (publicUrl) {
          record = await pb.collection(COLLECTION).update(record.id, { file_url: publicUrl });
        }
      }

      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:dokumen");
      notifyPmpziUpdated(COLLECTION);
      setMessage(editingItem ? "Dokumen ZI berhasil diperbarui." : "Dokumen ZI baru berhasil diunggah.");
      setOpenForm(false);
      setEditingItem(null);
      setForm(buildEmptyForm());
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menyimpan dokumen ZI.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (item) => {
    const nextState = !item.is_published;
    setTogglingId(item.id);
    setItems((prev) => prev.map((it) => (it.id === item.id ? { ...it, is_published: nextState } : it)));
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).update(item.id, { is_published: nextState });
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:dokumen");
      notifyPmpziUpdated(COLLECTION);
      setMessage(nextState ? "Dokumen ditayangkan di halaman publik." : "Dokumen dialihkan ke draft.");
    } catch (err) {
      setError(err?.message || "Gagal mengubah status publikasi.");
      fetchItems();
    } finally {
      setTogglingId(null);
    }
  };

  const handleMove = async (index, direction) => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= filteredItems.length) return;
    const src = filteredItems[index];
    const tgt = filteredItems[targetIndex];
    const idxA = items.findIndex((x) => x.id === src.id);
    const idxB = items.findIndex((x) => x.id === tgt.id);
    if (idxA === -1 || idxB === -1) return;

    const prev = items;
    const reordered = [...items];
    [reordered[idxA], reordered[idxB]] = [reordered[idxB], reordered[idxA]];
    const normalized = reordered.map((it, i) => ({ ...it, sort_order: i + 1 }));
    setItems(normalized);

    try {
      const pb = getPocketBase();
      await Promise.all([
        pb.collection(COLLECTION).update(normalized[idxA].id, { sort_order: normalized[idxA].sort_order }),
        pb.collection(COLLECTION).update(normalized[idxB].id, { sort_order: normalized[idxB].sort_order }),
      ]);
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:dokumen");
      notifyPmpziUpdated(COLLECTION);
      writeAdminCache(CACHE_KEY, normalized);
    } catch (err) {
      setItems(prev);
      setError(err?.message || "Gagal memperbarui urutan dokumen.");
    }
  };

  const handleDelete = async () => {
    if (!deletingId) return;
    setDeleting(true);
    try {
      const pb = getPocketBase();
      await pb.collection(COLLECTION).delete(deletingId);
      bustAdminAndPublicCache(CACHE_KEY, "pmpzi:dokumen");
      notifyPmpziUpdated(COLLECTION);
      setMessage("Dokumen ZI berhasil dihapus.");
      setDeletingId(null);
      fetchItems();
    } catch (err) {
      setError(err?.message || "Gagal menghapus dokumen ZI.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="space-y-6">
      <FloatingFeedback
        message={message}
        error={error}
        onClose={() => {
          setMessage("");
          setError("");
        }}
      />

      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-2xl font-black uppercase tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Dokumen &amp; SK Zona Integritas
          </h1>
          <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
            Kelola dokumen PDF Surat Keputusan, Maklumat, Kode Etik, dan Pedoman pendukung halaman 6 Area Perubahan ZI.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-5 py-3 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/25 transition-all hover:bg-emerald-500 active:scale-95"
        >
          <Plus className="h-4 w-4" />
          <span>Upload Dokumen PDF</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Dokumen</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{items.length}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900">
              <FileText className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tayang Publik</p>
              <p className="mt-1 text-2xl font-black text-emerald-600 dark:text-emerald-400 sm:text-3xl">{publishedCount}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:p-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tahun Dokumen Terbaru</p>
              <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">{latestYear}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-400">
              <Calendar className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari judul dokumen, nomor SK, atau area..."
              className="w-full rounded-xl border border-slate-200/80 bg-white py-2.5 pl-10 pr-4 text-xs font-semibold text-slate-900 placeholder:text-slate-400 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-800 dark:bg-slate-900/80 dark:text-white"
            />
          </div>

          <select
            value={areaFilter}
            onChange={(e) => setAreaFilter(e.target.value)}
            className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 outline-none focus:border-emerald-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-200"
          >
            <option value="all">Semua Area Perubahan</option>
            {PMPZI_AREAS.map((a) => (
              <option key={a} value={a}>{a}</option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-1 dark:border-slate-800 dark:bg-slate-900/80">
          {[
            { id: "all", label: "Semua" },
            { id: "published", label: "Tayang" },
            { id: "draft", label: "Draft" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                statusFilter === tab.id
                  ? "bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900"
                  : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900/80 sm:rounded-3xl">
        {loading ? (
          <div className="flex min-h-[260px] flex-col items-center justify-center gap-3 py-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-emerald-600" />
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Memuat Dokumen ZI...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center p-8 text-center">
            <FileText className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Belum Ada Dokumen
            </h3>
            <p className="mt-1 text-[11px] text-slate-400">
              Klik tombol Upload Dokumen PDF untuk menambahkan Surat Keputusan atau Pedoman ZI.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/75 text-[10px] font-black uppercase tracking-widest text-slate-400 dark:border-slate-800 dark:bg-slate-800/40">
                  <th className="w-16 px-4 py-3.5 text-center">Urut</th>
                  <th className="px-4 py-3.5">Dokumen</th>
                  <th className="px-4 py-3.5">Area / Tahun</th>
                  <th className="w-36 px-4 py-3.5 text-center">Status</th>
                  <th className="w-40 px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredItems.map((item, idx) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-0.5 rounded-xl bg-slate-100/70 p-1 dark:bg-slate-800/60">
                        <button
                          type="button"
                          onClick={() => handleMove(idx, "up")}
                          disabled={idx === 0}
                          className="rounded p-0.5 text-slate-400 hover:text-emerald-600 disabled:opacity-20"
                          title="Naikkan"
                        >
                          <ChevronUp className="h-3.5 w-3.5" />
                        </button>
                        <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleMove(idx, "down")}
                          disabled={idx === filteredItems.length - 1}
                          className="rounded p-0.5 text-slate-400 hover:text-emerald-600 disabled:opacity-20"
                          title="Turunkan"
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                        {item.document_number || "Dokumen ZI"}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {item.file_name || "PDF"}
                        {item.file_size ? ` • ${formatFileSize(item.file_size)}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {item.area}
                      </span>
                      <p className="mt-1 text-[11px] font-semibold text-slate-400">Tahun {item.year}</p>
                    </td>
                    <td className="px-4 py-3.5 text-center">
                      <div className="inline-flex flex-col items-center gap-1.5">
                        <StatusPill published={item.is_published} />
                        <ToggleSwitch
                          size="sm"
                          checked={item.is_published}
                          disabled={togglingId === item.id}
                          onChange={() => handleTogglePublish(item)}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {item.fileUrl && (
                          <>
                            <ActionIconButton
                              title="Pratinjau PDF"
                              variant="sky"
                              onClick={() => setPreviewDoc(item)}
                            >
                              <Eye />
                            </ActionIconButton>
                            <a
                              href={item.fileUrl}
                              download
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Unduh PDF"
                              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-emerald-600 shadow-sm transition hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800"
                            >
                              <Download className="h-4 w-4" />
                            </a>
                          </>
                        )}
                        <ActionIconButton title="Edit Dokumen" onClick={() => handleOpenEdit(item)}>
                          <Pencil />
                        </ActionIconButton>
                        <ActionIconButton
                          title="Hapus Dokumen"
                          variant="danger"
                          onClick={() => setDeletingId(item.id)}
                        >
                          <Trash2 />
                        </ActionIconButton>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Form Modal */}
      {openForm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={() => setOpenForm(false)} />
          <div className="relative flex max-h-[92vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-5 dark:border-slate-800">
              <div>
                <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white">
                  {editingItem ? "Edit Dokumen ZI" : "Upload Dokumen ZI Baru"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  File PDF akan tersimpan di PocketBase dan tampil otomatis di halaman 6 Area Perubahan ZI.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenForm(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-400 hover:bg-slate-200 dark:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  File PDF {editingItem ? "(Opsional jika ganti file)" : <span className="text-rose-500">*</span>}
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex w-full items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-5 text-xs font-bold text-emerald-700 transition hover:bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-400"
                >
                  <Upload className="h-5 w-5" />
                  <span>
                    {form.file
                      ? `${form.file.name} (${formatFileSize(form.file.size)})`
                      : editingItem?.file_name
                      ? `File saat ini: ${editingItem.file_name} — klik untuk ganti`
                      : "Pilih file PDF (maks. 20 MB)"}
                  </span>
                </button>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Judul Dokumen <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: SK Penetapan Maklumat Pelayanan 2026"
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Nomor SK / Label
                  </label>
                  <input
                    type="text"
                    value={form.document_number}
                    onChange={(e) => setForm((p) => ({ ...p, document_number: e.target.value }))}
                    placeholder="Contoh: SK No. 46 Tahun 2026"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Tahun
                  </label>
                  <input
                    type="number"
                    min="2000"
                    max="2100"
                    value={form.year}
                    onChange={(e) => setForm((p) => ({ ...p, year: e.target.value }))}
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Area Perubahan ZI
                </label>
                <select
                  value={form.area}
                  onChange={(e) => setForm((p) => ({ ...p, area: e.target.value }))}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {PMPZI_AREAS.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Deskripsi Singkat
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Ringkasan singkat isi dokumen (opsional)..."
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <ToggleSwitch
                checked={form.is_published}
                onChange={(val) => setForm((p) => ({ ...p, is_published: val }))}
                label="Status Publikasi"
                description={form.is_published ? "Tampil langsung di halaman publik Zona Integritas" : "Disimpan sebagai draft internal"}
              />

              <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setOpenForm(false)}
                  className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-50"
                >
                  {saving ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Upload & Simpan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <PdfViewerModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        fileUrl={previewDoc?.fileUrl}
        title={previewDoc?.title}
        subtitle={previewDoc?.document_number ? `${previewDoc.document_number} • Dokumen Resmi ZI` : "Dokumen Resmi ZI"}
      />

      <DeleteConfirmModal
        open={Boolean(deletingId)}
        onConfirm={handleDelete}
        onCancel={() => setDeletingId(null)}
        loading={deleting}
        title="Hapus Dokumen ZI?"
        description="Dokumen PDF beserta datanya akan dihapus permanen dari sistem."
      />
    </section>
  );
}
