import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

export function useMvpAction() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function run(task: () => Promise<unknown>, success: string) {
    setPending(true);
    try {
      await task();
      toast.success(success);
      if (router.state.location.pathname === "/painel/clientes") {
        await queryClient.invalidateQueries({ queryKey: ["management-clients"] });
        await queryClient.invalidateQueries({ queryKey: ["agenda-clients"] });
      }
      const activeRouteId = router.state.matches.at(-1)?.routeId;
      if (activeRouteId) {
        void router.invalidate({ filter: (match) => match.routeId === activeRouteId });
      }
      return true;
    } catch (cause) {
      toast.error(cause instanceof Error ? cause.message : "Não foi possível concluir a operação.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, run };
}
