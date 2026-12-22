"use client";

import React, { useState, useEffect } from "react";
import Link from "@/components/common/NextLink";
import { usePathname } from "@/hooks/useNextNavigation";
import { PERMISSIONS } from "@/lib/permissions";
import { SidebarNavLink } from "./SidebarUI";
import { DashboardIcon, NewsIcon, FolderIcon, SliderIcon, UsersIcon, AuditIcon, MailIcon, GalleryIcon, SeksiIcon, MaintenanceIcon, SettingsIcon, YoutubeIcon, PmpziIcon, ChevronDownIcon } from "./SidebarIcons";

function hasAccess(context, permission) {
  if (!context) return false;
  if (context.isSuperAdmin) return true;
  if (!Array.isArray(context.permissions)) return false;
  if (context.permissions.includes(permission)) return true;
  const prefix = permission.split(":")[0];
  return context.permissions.includes(prefix);
}

export default function AdminSidebar({ profile, role, permissionContext, onNavigate, onClose, isCollapsed = false, setIsCollapsed }) {
  const pathname = usePathname();
  const ctx = permissionContext;
  const isPmpziActive = pathname.startsWith("/admin/pmpzi");
  const [pmpziOpen, setPmpziOpen] = useState(isPmpziActive);

  useEffect(() => {
    if (isPmpziActive) {
      setPmpziOpen(true);
    }
  }, [isPmpziActive]);

  const showPmpzi =
    role === "super_admin" ||
    role === "admin" ||
    hasAccess(ctx, PERMISSIONS.PMPZI_VIEW) ||
    hasAccess(ctx, PERMISSIONS.PMPZI_MANAGE);

  const pmpziChildren = [
    { href: "/admin/pmpzi/dokumen", label: "Dokumen & SK ZI", active: pathname.startsWith("/admin/pmpzi/dokumen") },
    { href: "/admin/pmpzi/berita", label: "Berita ZI", active: pathname.startsWith("/admin/pmpzi/berita") },
    { href: "/admin/pmpzi/video", label: "Video ZI", active: pathname.startsWith("/admin/pmpzi/video") },
  ];

  const links = [
    { href: "/admin", label: "Dashboard", icon: <DashboardIcon />, active: pathname === "/admin", show: hasAccess(ctx, PERMISSIONS.DASHBOARD_VIEW) },
    { href: "/admin/berita", label: "Berita", icon: <NewsIcon />, active: pathname.startsWith("/admin/berita"), show: hasAccess(ctx, PERMISSIONS.BERITA_VIEW) },
    { href: "/admin/seksi", label: "Kepegawaian & Seksi", icon: <SeksiIcon />, active: pathname.startsWith("/admin/seksi"), show: hasAccess(ctx, PERMISSIONS.SEKSI_MANAGE) },
    { href: "/admin/galeri", label: "Galeri Visual", icon: <GalleryIcon />, active: pathname.startsWith("/admin/galeri"), show: hasAccess(ctx, PERMISSIONS.GALERI_VIEW) },
    { href: "/admin/laporan", label: "Dokumen Laporan", icon: <FolderIcon />, active: pathname === "/admin/laporan" || pathname.startsWith("/admin/laporan/"), show: hasAccess(ctx, PERMISSIONS.LAPORAN_VIEW) },
    { href: "/admin/homepage-slides", label: "Infografis", icon: <SliderIcon />, active: pathname.startsWith("/admin/homepage-slides"), show: hasAccess(ctx, PERMISSIONS.HOMEPAGE_SLIDES_VIEW) },
    { href: "/admin/youtube", label: "Dokumentasi YouTube", icon: <YoutubeIcon />, active: pathname.startsWith("/admin/youtube"), show: hasAccess(ctx, PERMISSIONS.HOMEPAGE_SLIDES_VIEW) },
    { type: "pmpzi-group", show: showPmpzi },
    { href: "/admin/users", label: "Kelola Pengguna", icon: <UsersIcon />, active: pathname.startsWith("/admin/users"), show: role === "super_admin" || hasAccess(ctx, PERMISSIONS.USER_VIEW) },

    { href: "/admin/pengaturan", label: "Pengaturan Identitas", icon: <SettingsIcon />, active: pathname.startsWith("/admin/pengaturan"), show: role === "super_admin" },

  ];

  return (
    <div className="flex h-full flex-col bg-white dark:bg-slate-950">
      <SidebarHeader onClose={onClose} isCollapsed={isCollapsed} />
      <div className="flex-1 overflow-y-auto px-5 py-8 no-scrollbar">
        {!isCollapsed && (
          <p className="mb-5 px-5 text-[9px] font-black uppercase tracking-[0.4em] text-slate-400 dark:text-slate-500">Menu Navigasi</p>
        )}
        <nav className="space-y-3 no-scrollbar">
          {links.filter(l => l.show).map((l) => {
            if (l.type === "pmpzi-group") {
              if (isCollapsed) {
                return (
                  <SidebarNavLink
                    key="pmpzi-collapsed"
                    href="/admin/pmpzi/dokumen"
                    label="PMPZI (Zona Integritas)"
                    icon={<PmpziIcon />}
                    active={isPmpziActive}
                    onNavigate={onNavigate}
                    isCollapsed={isCollapsed}
                  />
                );
              }
              return (
                <div key="pmpzi-group" className="space-y-1.5">
                  <button
                    type="button"
                    onClick={() => setPmpziOpen((prev) => !prev)}
                    aria-expanded={pmpziOpen}
                    className={`group flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-3.5 text-[11px] font-black uppercase tracking-widest transition-all ${
                      isPmpziActive
                        ? "bg-slate-900 text-white shadow-xl shadow-slate-900/10 dark:bg-white dark:text-black dark:shadow-white/5"
                        : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <span className={`flex-shrink-0 transition-colors ${isPmpziActive ? "text-emerald-400" : "text-slate-400 group-hover:text-emerald-700"}`}>
                        <PmpziIcon />
                      </span>
                      <span>PMPZI</span>
                    </span>
                    <ChevronDownIcon
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${pmpziOpen ? "rotate-180" : ""} ${isPmpziActive ? "text-emerald-400" : "text-slate-400"}`}
                    />
                  </button>

                  {pmpziOpen && (
                    <div className="ml-5 space-y-1 border-l-2 border-slate-100 pl-3 dark:border-white/10">
                      {pmpziChildren.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href}
                          onClick={onNavigate}
                          className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-[10px] font-black uppercase tracking-wider transition-all ${
                            child.active
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
                              : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white"
                          }`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full transition-colors ${child.active ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-600"}`} />
                          <span>{child.label}</span>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              );
            }
            return <SidebarNavLink key={l.href} {...l} onNavigate={onNavigate} isCollapsed={isCollapsed} />;
          })}
        </nav>
      </div>
    </div>
  );
}

function SidebarHeader({ onClose, isCollapsed }) {
  return (
    <div className={`flex items-center border-b-2 border-slate-50 py-6 dark:border-white/5 ${isCollapsed ? 'justify-center px-4' : 'justify-between px-6'}`}>
      {!isCollapsed ? (
        <div className="group cursor-default">
          <div className="flex items-center gap-2 mb-1">
            <div className="h-1 w-1 rounded-full bg-emerald-500" />
            <p className="text-[9px] font-black uppercase tracking-[0.4em] text-emerald-700 dark:text-emerald-400">Admin CMS</p>
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white uppercase leading-none tracking-tight">Kemenag Barito Utara</h2>
        </div>
      ) : (
        <div className="flex items-center justify-center h-8 w-8 rounded-xl bg-slate-50 dark:bg-slate-800">
          <div className="h-2 w-2 rounded-full bg-emerald-500" />
        </div>
      )}

      {/* Mobile Close Button */}
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border-2 border-slate-50 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 hover:border-rose-100 dark:border-white/5 dark:text-slate-400 dark:hover:bg-rose-950/20 dark:hover:text-rose-400 lg:hidden"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      )}
    </div>
  );
}

