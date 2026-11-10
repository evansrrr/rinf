import { Outlet } from "react-router";
import { LeftSidebar } from "../components/LeftSidebar";
import { Sidebar } from "../components/Sidebar";

export default function FeedLayout() {
  return (
    <div className="mx-auto flex max-w-[1280px] gap-6 px-4 py-6">
      <aside className="hidden w-[220px] shrink-0 xl:block">
        <LeftSidebar />
      </aside>
      <main className="min-w-0 flex-1">
        <Outlet />
      </main>
      <aside className="hidden w-[300px] shrink-0 lg:block">
        <Sidebar />
      </aside>
    </div>
  );
}
