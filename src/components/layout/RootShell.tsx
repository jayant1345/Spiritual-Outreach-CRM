"use client";

import React, { useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import Header from "./Header";
import MobileBottomNav from "./MobileBottomNav";
import AddPersonModal from "../people/AddPersonModal";
import CallActionModal from "../calling/CallActionModal";
import SendWhatsAppModal from "../whatsapp/SendWhatsAppModal";
import PersonModal from "../people/PersonModal";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { WorkspaceProvider } from "@/contexts/WorkspaceContext";

export const CRMContext = React.createContext<{
  openPersonModal: (id: string, queue?: string[]) => void;
  openCallModal: (person: any) => void;
  openWhatsAppModal: (person: any) => void;
  openAddPersonModal: () => void;
  refreshTrigger: number;
  triggerRefresh: () => void;
}>({
  openPersonModal: () => {},
  openCallModal: () => {},
  openWhatsAppModal: () => {},
  openAddPersonModal: () => {},
  refreshTrigger: 0,
  triggerRefresh: () => {},
});

function AuthenticatedAppShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const [isAddPersonOpen, setIsAddPersonOpen] = useState(false);
  const [selectedPersonForCall, setSelectedPersonForCall] = useState<any>(null);
  const [selectedPersonForWhatsApp, setSelectedPersonForWhatsApp] = useState<any>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [personQueue, setPersonQueue] = useState<string[]>([]);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const triggerRefresh = () => setRefreshTrigger((prev) => prev + 1);

  // Close mobile drawer on route change
  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!loading && !user && pathname !== "/login") {
      router.push("/login");
    }
  }, [user, loading, pathname, router]);

  if (pathname === "/login") {
    return <>{children}</>;
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center">
        <div className="w-12 h-12 rounded-2xl bg-[#08415C] border-2 border-[#D4AF37] flex items-center justify-center animate-pulse mb-3 shadow-lg">
          <span className="text-[#D4AF37] font-bold text-lg">ॐ</span>
        </div>
        <div className="text-sm font-semibold text-[#08415C]">Connecting to Chandkheda CRM...</div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <CRMContext.Provider
      value={{
        openPersonModal: (id, queue) => {
          setSelectedPersonId(id);
          setPersonQueue(queue && Array.isArray(queue) ? queue : []);
        },
        openCallModal: (person) => setSelectedPersonForCall(person),
        openWhatsAppModal: (person) => setSelectedPersonForWhatsApp(person),
        openAddPersonModal: () => setIsAddPersonOpen(true),
        refreshTrigger,
        triggerRefresh,
      }}
    >
      <div className="min-h-screen bg-[#FAF8F5] flex relative overflow-x-hidden">
        {/* Divine Sri Sri Radha Govind Ahmedabad Devotional Soft Aura Background */}
        <div 
          className="fixed inset-0 pointer-events-none z-0 transition-opacity duration-700"
          style={{
            backgroundImage: "url('/images/radha-govind-watermark.jpg'), url('/images/radha-govind-app.jpg')",
            backgroundSize: "cover",
            backgroundPosition: "center 10%",
            backgroundAttachment: "fixed",
            opacity: 0.10,
            filter: "contrast(102%) brightness(105%)",
          }}
        />
        {/* Soft golden ambient gradient overlay to ensure crisp readability */}
        <div className="fixed inset-0 pointer-events-none z-0 bg-gradient-to-b from-[#FAF8F5]/60 via-transparent to-[#FAF8F5]/80" />


        <Sidebar
          onOpenAddPerson={() => setIsAddPersonOpen(true)}
          mobileOpen={mobileNavOpen}
          onCloseMobile={() => setMobileNavOpen(false)}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
        />

        <div
          className={`flex-1 flex flex-col min-h-screen min-w-0 w-full max-w-full relative z-10 transition-all duration-300 ml-0 ${
            sidebarCollapsed ? "lg:ml-20" : "lg:ml-72"
          }`}
        >
          <Header
            onOpenAddPerson={() => setIsAddPersonOpen(true)}
            onOpenMobileMenu={() => setMobileNavOpen(true)}
          />
          <main className="flex-1 p-3 sm:p-8 max-w-7xl w-full mx-auto min-w-0 pb-20 lg:pb-8">{children}</main>
          <MobileBottomNav onOpenMobileMenu={() => setMobileNavOpen(true)} />
        </div>

        <AddPersonModal
          isOpen={isAddPersonOpen}
          onClose={() => setIsAddPersonOpen(false)}
          onPersonAdded={triggerRefresh}
        />

        <PersonModal
          isOpen={!!selectedPersonId}
          onClose={() => {
            setSelectedPersonId(null);
            setPersonQueue([]);
          }}
          personId={selectedPersonId}
          personIdsList={personQueue}
          onNavigatePerson={(newId) => setSelectedPersonId(newId)}
          // Keep the profile open underneath: call / WhatsApp modals open on top of it
          onOpenCallModal={(p) => setSelectedPersonForCall(p)}
          onOpenWhatsAppModal={(p) => setSelectedPersonForWhatsApp(p)}
          onPersonUpdated={triggerRefresh}
        />

        {/* Rendered after the profile so they stack above it */}
        <CallActionModal
          isOpen={!!selectedPersonForCall}
          onClose={() => setSelectedPersonForCall(null)}
          person={selectedPersonForCall}
          onCallLogged={triggerRefresh}
        />

        <SendWhatsAppModal
          isOpen={!!selectedPersonForWhatsApp}
          onClose={() => setSelectedPersonForWhatsApp(null)}
          person={selectedPersonForWhatsApp}
          onSentSuccess={triggerRefresh}
        />
      </div>
    </CRMContext.Provider>
  );
}

export default function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <WorkspaceProvider>
        <AuthenticatedAppShell>{children}</AuthenticatedAppShell>
      </WorkspaceProvider>
    </AuthProvider>
  );
}
