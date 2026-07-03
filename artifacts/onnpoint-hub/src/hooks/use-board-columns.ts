import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

const API = import.meta.env.VITE_API_URL ?? "/api";

export type ColumnType = "text" | "number" | "date" | "checkbox" | "url";

export interface BoardColumn {
  id: number;
  boardType: string;
  name: string;
  type: ColumnType;
  displayOrder: number;
  createdAt: string;
}

async function fetchColumns(boardType: string): Promise<BoardColumn[]> {
  const res = await fetch(`${API}/board-columns?boardType=${encodeURIComponent(boardType)}`);
  if (!res.ok) throw new Error("Failed to fetch columns");
  return res.json();
}

async function createColumn(data: { boardType: string; name: string; type: ColumnType; displayOrder?: number }): Promise<BoardColumn> {
  const res = await fetch(`${API}/board-columns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to create column");
  return res.json();
}

async function deleteColumn(id: number): Promise<void> {
  const res = await fetch(`${API}/board-columns/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete column");
}

async function renameColumn(id: number, name: string): Promise<BoardColumn> {
  const res = await fetch(`${API}/board-columns/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("Failed to rename column");
  return res.json();
}

async function patchItemCustomFields(itemId: number, customFields: Record<string, unknown>): Promise<void> {
  const res = await fetch(`${API}/items/${itemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ customFields }),
  });
  if (!res.ok) throw new Error("Failed to update item");
}

export function useBoardColumns(boardType: string) {
  return useQuery<BoardColumn[]>({
    queryKey: ["board-columns", boardType],
    queryFn: () => fetchColumns(boardType),
  });
}

export function useCreateBoardColumn(boardType: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: { name: string; type: ColumnType }) =>
      createColumn({ ...data, boardType }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board-columns", boardType] }),
  });
}

export function useDeleteBoardColumn(boardType: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteColumn(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board-columns", boardType] }),
  });
}

export function useRenameBoardColumn(boardType: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) => renameColumn(id, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["board-columns", boardType] }),
  });
}

export function usePatchItemCustomFields() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, customFields }: { itemId: number; customFields: Record<string, unknown> }) =>
      patchItemCustomFields(itemId, customFields),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["items"] }),
  });
}
