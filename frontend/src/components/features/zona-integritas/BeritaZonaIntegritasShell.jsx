"use client";

import React, { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Newspaper,
  Search,
  Calendar,
  User,
  Eye,
  ArrowRight,
  Filter,
  X,
} from "lucide-react";
import Providers from "@/components/layout/Providers";
import Header from "@/components/layout/Header/Header";
import Footer from "@/components/layout/Footer/Footer";
import PageBanner from "@/components/common/PageBanner";
import { getPocketBase } from "@/lib/pocketbase/client";
import {
  PMPZI_BERITA_CATEGORIES,
  resolvePmpziBerita,
  stripHtml,
} from "@/lib/pmpzi";
import { usePmpziRealtime } from "@/hooks/usePmpziRealtime";
import { sanitizeEditorHtml } from "@/lib/berita-utils";

export default function BeritaZonaIntegritasShell({ initialNews = [] }) {
  const [mounted, setMounted] = useState(false);
  const [newsList, setNewsList] = useState(() =>
    Array.isArray(initialNews) ? initialNews : []
  );
  const [loading, setLoading] = useState(
    () => !(Array.isArray(initialNews) && initialNews.length > 0)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");
  const [activeNews, setActiveNews] = useState(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const loadNews = React.useCallback(async () => {
    try {
      const pb = getPocketBase();
      const records = await pb.collection("pmpzi_berita").getFullList({
        filter: "is_published = true",
        sort: "sort_order,-published_at",
        requestKey: null,
      });
      const resolved = (records || []).map(resolvePmpziBerita).filter(Boolean);
      setNewsList(resolved);
    } catch (err) {
      console.error("[PMPZI] Gagal memuat berita ZI:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (Array.isArray(initialNews) && initialNews.length > 0) return;
    loadNews();
  }, [initialNews, loadNews]);

  usePmpziRealtime("pmpzi_berita", loadNews);

  useEffect(() => {
    if (activeNews) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [activeNews]);

  const categories = useMemo(() => {
    const dynamicCats = new Set(PMPZI_BERITA_CATEGORIES);
    for (const item of newsList) {
      if (item.category) dynamicCats.add(item.category);
    }
    return [
      { id: "all", label: "Semua Berita" },
      ...Array.from(dynamicCats).map((cat) => ({ id: cat, label: cat })),
    ];
  }, [newsList]);

  const filteredNews = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return newsList.filter((item) => {
      const matchesCategory =
        selectedCategory === "all" || item.category === selectedCategory;
      const matchesSearch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.excerpt.toLowerCase().includes(q) ||
        item.author.toLowerCase().includes(q) ||
        stripHtml(item.content).toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [newsList, selectedCategory, searchQuery]);

  const handleOpenNews = (news) => {
    setActiveNews(news);
    if (!news?.id) return;
    fetch(`/api/pmpzi/berita/${encodeURIComponent(news.id)}/view`, {
      method: "POST",
      keepalive: true,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        const nextViews = payload?.data?.views ?? payload?.views;
        if (typeof nextViews === "number") {
          setNewsList((prev) => prev.map((it) => (it.id === news.id ? { ...it, views: nextViews } : it)));
          setActiveNews((prev) => (prev && prev.id === news.id ? { ...prev, views: nextViews } : prev));
        }
      })
      .catch(() => {});
  };

  return (
    <Providers>
      <Header />
      <main id="konten-utama" className="min-h-screen pt-24 sm:pt-28 md:pt-32 lg:pt-36 xl:pt-40">
        <main className="min-h-screen bg-slate-50 transition-colors dark:bg-slate-950">
          <PageBanner
            title="Berita & Informasi Zona Integritas"
            description="Kabar terkini mengenai kegiatan, sosialisasi, dan aksi nyata Pembangunan Zona Integritas (ZI) WBK/WBBM di lingkungan Kankemenag Kab. Barito Utara."
            breadcrumb={[
              { label: "Beranda", href: "/beranda" },
              { label: "Zona Integritas", href: "/zona-integritas/area-perubahan-zi" },
              { label: "Berita Zona Integritas" },
            ]}
          />

          <section className="relative w-full px-6 py-8 sm:px-10 sm:py-12 lg:px-16 xl:px-20">
            <div className="w-full space-y-8 sm:space-y-10">
              {/* Header Search & Filter Bar */}
              <div className="flex flex-col gap-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-md dark:border-slate-800 dark:bg-slate-900 sm:p-7">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300/60 bg-emerald-100/80 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <Newspaper className="h-3.5 w-3.5" />
                      <span>Kabar Integritas</span>
                    </div>
                    <h2 className="mt-2 text-2xl font-black text-slate-900 dark:text-slate-100 sm:text-3xl">
                      Daftar Berita Pembangunan ZI
                    </h2>
                  </div>

                  {/* Search Bar */}
                  <div className="relative min-w-[280px] sm:min-w-[360px]">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari berita ZI, topik, atau kata kunci..."
                      className="w-full rounded-2xl border border-slate-200 bg-slate-50/80 pl-10 pr-4 py-3 text-xs font-semibold text-slate-900 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-emerald-400"
                    />
                    {searchQuery && (
                      <button
                        onClick={() => setSearchQuery("")}
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Filter Tabs */}
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="mr-2 flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                    <Filter className="h-3.5 w-3.5" />
                    <span>Kategori:</span>
                  </span>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`rounded-xl px-3.5 py-2 text-xs font-bold transition-all duration-200 ${
                        selectedCategory === cat.id
                          ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/20 dark:bg-emerald-500"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* News Cards Grid */}
              {loading ? (
                <div className="grid gap-6 md:grid-cols-2">
                  {[1, 2, 3, 4].map((s) => (
                    <div
                      key={s}
                      className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                    />
                  ))}
                </div>
              ) : filteredNews.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
                  <Newspaper className="h-12 w-12 text-slate-300 dark:text-slate-600" />
                  <h3 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
                    {newsList.length === 0 ? "Belum ada berita ZI dipublikasikan" : "Berita tidak ditemukan"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {newsList.length === 0
                      ? "Tambahkan berita melalui panel admin menu PMPZI → Berita ZI."
                      : "Coba gunakan kata kunci pencarian lain atau pilih kategori lain."}
                  </p>
                </div>
              ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-2">
                  {filteredNews.map((news) => (
                    <article
                      key={news.id}
                      className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-md transition-all duration-300 hover:-translate-y-1 hover:border-emerald-500/40 hover:shadow-xl dark:border-slate-800 dark:bg-slate-900"
                    >
                      {news.coverUrl && (
                        <div className="aspect-[16/8] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                          <img
                            src={news.coverUrl}
                            alt={news.title}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                      )}

                      <div className="space-y-4 p-6 sm:p-7">
                        <div className="flex items-center justify-between gap-3">
                          <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${news.badgeColor}`}>
                            {news.category}
                          </span>
                          <div className="flex items-center gap-3 text-xs text-slate-400">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3.5 w-3.5" />
                              {news.date}
                            </span>
                            <span className="flex items-center gap-1">
                              <Eye className="h-3.5 w-3.5" />
                              {news.views}
                            </span>
                          </div>
                        </div>

                        <div>
                          <h3 className="text-lg font-black leading-snug text-slate-900 group-hover:text-emerald-700 dark:text-slate-100 dark:group-hover:text-emerald-400 sm:text-xl">
                            {news.title}
                          </h3>
                          <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                            {news.excerpt || stripHtml(news.content).slice(0, 180)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-4 dark:border-slate-800 dark:bg-slate-900/50">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                          <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{news.author}</span>
                        </div>

                        <button
                          onClick={() => handleOpenNews(news)}
                          className="group/btn inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-md transition-all hover:bg-emerald-500 hover:shadow-[0_4px_15px_rgba(16,185,129,0.3)]"
                        >
                          <span>Baca Selengkapnya</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-1" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Modal Detail Berita */}
          {mounted &&
            activeNews &&
            createPortal(
              <div
                className="fixed inset-0 z-[99999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm transition-all duration-300 sm:p-6"
                onClick={() => setActiveNews(null)}
              >
                <div
                  className="relative flex h-[85vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-slate-700/60 bg-slate-900 text-slate-100 shadow-2xl animate-in zoom-in-95 duration-200"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Header Modal */}
                  <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/95 px-6 py-4">
                    <div className="flex items-center gap-2">
                      <span className={`rounded-full px-3 py-0.5 text-xs font-bold ${activeNews.badgeColor}`}>
                        {activeNews.category}
                      </span>
                      <span className="text-xs text-slate-400">• {activeNews.date}</span>
                    </div>

                    <button
                      onClick={() => setActiveNews(null)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-400 transition-colors hover:bg-red-500/20 hover:text-red-400"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  {/* Body Content Scrollable */}
                  <div className="flex-1 space-y-6 overflow-y-auto p-6 sm:p-8">
                    {activeNews.coverUrl && (
                      <img
                        src={activeNews.coverUrl}
                        alt={activeNews.title}
                        className="max-h-80 w-full rounded-2xl object-cover"
                      />
                    )}

                    <div>
                      <h2 className="text-2xl font-black text-white sm:text-3xl">
                        {activeNews.title}
                      </h2>
                      <div className="mt-3 flex items-center gap-4 text-xs text-slate-400">
                        <span className="flex items-center gap-1.5">
                          <User className="h-4 w-4 text-emerald-400" />
                          {activeNews.author}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Eye className="h-4 w-4 text-emerald-400" />
                          {activeNews.views} Dilihat
                        </span>
                      </div>
                    </div>

                    <div
                      className="prose prose-invert max-w-none space-y-4 whitespace-pre-line text-sm leading-relaxed text-slate-300"
                      dangerouslySetInnerHTML={{ __html: sanitizeEditorHtml(activeNews.content) }}
                    />
                  </div>

                  {/* Footer Modal */}
                  <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950 px-6 py-4 text-xs text-slate-400">
                    <span>Humas Kankemenag Kabupaten Barito Utara</span>
                    <button
                      onClick={() => setActiveNews(null)}
                      className="rounded-xl bg-slate-800 px-4 py-2 font-bold text-white hover:bg-slate-700"
                    >
                      Tutup Berita
                    </button>
                  </div>
                </div>
              </div>,
              document.body
            )}
        </main>
      </main>
      <Footer />
    </Providers>
  );
}
