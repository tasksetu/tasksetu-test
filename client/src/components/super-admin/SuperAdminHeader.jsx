import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { LogOut, Edit3, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getUserDisplayName } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/user-avatar";
import { getRoleDisplayName } from "../RoleSwitcher";
import { useAuthStore } from "../../stores/useAuthStore";

export default function SuperAdminHeader() {
  const [, setLocation] = useLocation();
  const { logout } = useAuthStore();
  const queryClient = useQueryClient();

  const cachedUser = useMemo(() => {
    try {
      const raw = localStorage.getItem("user");
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, []);

  const { data: authUser } = useQuery({
    queryKey: ["/api/auth/verify"],
  });

  const { data: profileUser } = useQuery({
    queryKey: ["/api/profile"],
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  // Merge cached, auth, and profile data (profile takes highest priority)
  const user = {
    ...cachedUser,
    ...authUser,
    ...profileUser,
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem("token");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("expiredLicenseWarning");
      sessionStorage.removeItem("expiredLicenseWarningShown");
      logout();
      queryClient.clear();
      setLocation("/login");
    } catch (error) {
      console.error("Logout error:", error);
      localStorage.removeItem("token");
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("expiredLicenseWarning");
      sessionStorage.removeItem("expiredLicenseWarningShown");
      logout();
      queryClient.clear();
      setLocation("/login");
    }
  };

  const displayName = getUserDisplayName(user) || "Super Admin";
  const primaryRole =
    user?.activeRole ||
    (Array.isArray(user?.role) ? user.role[0] : user?.role) ||
    "super_admin";
  const roleLabel = getRoleDisplayName(primaryRole) || "Super Admin";

  return (
    <header className="bg-white border-b border-gray-200 h-16 flex-shrink-0 flex items-center justify-end px-4 sm:px-6 shadow-xs">
      {/* Right side - Secure session indicator & Profile menu */}
      <div className="flex items-center space-x-2 sm:space-x-3">
        <div className="hidden sm:flex items-center space-x-1.5 h-8 bg-blue-50 text-blue-700 px-2.5 rounded-sm text-xs md:text-sm">
          <Lock className="w-3.5 h-3.5" />
          <span className="font-medium">Secure Session</span>
        </div>

        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild> 
            <Button
              variant="ghost"
              className="relative h-8 w-8 rounded-full p-0 hover:bg-gray-100 focus:outline-none focus:ring-0 focus:ring-offset-0 focus-visible:ring-0 focus-visible:ring-offset-0"
            >
              <UserAvatar
                user={user}
                size="md"
                className="h-7 w-7 sm:h-8 sm:w-8"
              />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-56 sm:w-64 bg-white border border-gray-200 shadow-lg overflow-visible !rounded-sm"
            align="end"
            side="bottom"
            sideOffset={4}
          >
            <div className="flex flex-col space-y-1 p-2 sm:p-3 bg-gray-50 border-b">
              <p
                className="text-xs sm:text-sm font-semibold text-gray-900 leading-none truncate"
                title={displayName}
              >
                {displayName}
              </p>
              <p
                className="text-xs text-gray-500 leading-none truncate"
                title={user?.email}
              >
                {user?.email || ""}
              </p>
              <p className="text-xs text-blue-600 font-medium mt-1 capitalize">
                {roleLabel}
              </p>
            </div>
            <DropdownMenuItem
              onClick={() => setLocation("/super-admin/edit-profile")}
              className="cursor-pointer hover:bg-gray-50 text-xs sm:text-sm"
            >
              <Edit3 className="mr-2 sm:mr-3 h-3 w-3 sm:h-4 sm:w-4 text-gray-500" />
              <span>Edit Profile</span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={handleLogout}
              className="cursor-pointer hover:bg-red-50 text-red-600 focus:text-red-600 text-xs sm:text-sm"
            >
              <LogOut className="mr-2 sm:mr-3 h-3 w-3 sm:h-4 sm:w-4" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}