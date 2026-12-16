"use client";

import React, { useEffect, useState } from "react";
import { Modal } from "../common/Modal";
import { ArrowRightLeft, Copy, Merge } from "lucide-react";

export type TransferMode = "move" | "copy" | "merge";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  mode: TransferMode;
  /** The batch the user is looking at */
  currentBatch: { id: string; batchName: string; courseTitle?: string };
  /** move / copy: the selected enrollments */
  enrollmentIds?: string[];
  onDone: (message: string) => void;
}

const TITLES: Record<TransferMode, string> = {
  move: "Move to another batch",
  copy: "Add to another batch",
  merge: "Merge batches",
};

export default function BatchTransferModal({ isOpen, onClose, mode, currentBatch, enrollmentIds = [], onDone }: Props) {
  const [batches, setBatches] = useState<{ id: string; label: string; count: number; active: boolean }[]>([]);
  const [otherBatchId, setOtherBatchId] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setOtherBatchId("");
    setError(null);
    fetch("/api/courses")
      .then((r) => r.json())
      .then((data) => {
        if (!Array.isArray(data)) return;
        const list: { id: string; label: string; count: number; active: boolean }[] = [];
        data.forEach((c: any) =>
          (c.batches || []).forEach((b: any) => {
            if (b.id === currentBatch.id) return;
            list.push({
              id: b.id,
              label: `${(c.title || "").split("—")[0].trim()} › ${b.batchName}`,
              count: b.enrollments?.length ?? b._count?.enrollments ?? 0,
              active: b.active !== false,
            });
          })
        );
        setBatches(list);
      })
      .catch(console.error);
  }, [isOpen, currentBatch.id]);

  const other = batches.find((b) => b.id === otherBatchId);
  const here = `${currentBatch.courseTitle ? `${currentBatch.courseTitle.split("—")[0].trim()} › ` : ""}${currentBatch.batchName}`;

  const handleConfirm = async () => {
    if (!otherBatchId) return;
    setWorking(true);
    setError(null);
    try {
      const body =
        mode === "merge"
          ? { mode, fromBatchId: otherBatchId, toBatchId: currentBatch.id }
          : { mode, enrollmentIds, toBatchId: otherBatchId };
      const res = await fetch("/api/courses/batches/transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transfer failed");
      onDone(data.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setWorking(false);
    }
  };

  const Icon = mode === "merge" ? Merge : mode === "copy" ? Copy : ArrowRightLeft;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={TITLES[mode]} maxWidth="md">
      <div className="space-y-3 text-xs">
        {mode !== "merge" && (
          <p className="text-stone-600">
            <strong>{enrollmentIds.length}</strong> selected member(s) from <strong>{here}</strong>
          </p>
        )}

        <div>
          <label className="block text-[11px] font-bold text-stone-600 uppercase mb-1">
            {mode === "merge" ? "Batch to merge in (it will be emptied)" : "Target batch"}
          </label>
          <select
            value={otherBatchId}
            onChange={(e) => setOtherBatchId(e.target.value)}
            className="w-full p-2 border border-stone-300 rounded-lg bg-white"
          >
            <option value="">— Choose batch —</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label} ({b.count}){b.active ? "" : " – inactive"}
              </option>
            ))}
          </select>
        </div>

        {other && (
          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
            {mode === "merge" ? (
              <>
                All <strong>{other.count}</strong> member(s) of <strong>{other.label}</strong> move into{" "}
                <strong>{here}</strong>. <strong>{other.label}</strong> is then marked inactive (its sessions and attendance history are kept).
              </>
            ) : mode === "move" ? (
              <>
                The selected member(s) leave <strong>{here}</strong> and join <strong>{other.label}</strong>.
              </>
            ) : (
              <>
                The selected member(s) stay in <strong>{here}</strong> and are also added to <strong>{other.label}</strong>.
              </>
            )}
          </div>
        )}

        {error && <div className="p-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">⚠️ {error}</div>}

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-3 py-1.5 border border-stone-300 rounded-lg font-semibold text-stone-600">
            Cancel
          </button>
          <button
            type="button"
            disabled={!otherBatchId || working}
            onClick={handleConfirm}
            className="px-3.5 py-1.5 bg-[#08415C] text-white rounded-lg font-bold disabled:opacity-50 flex items-center gap-1.5"
          >
            <Icon className="w-3.5 h-3.5" />
            {working ? "Working..." : mode === "merge" ? "Merge batches" : mode === "copy" ? "Add to batch" : "Move members"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
