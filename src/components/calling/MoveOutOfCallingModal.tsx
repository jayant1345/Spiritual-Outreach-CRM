"use client";

import React from "react";
import { Modal } from "../common/Modal";
import { Moon, HeartHandshake } from "lucide-react";

interface Props {
  isOpen: boolean;
  personName: string;
  onClose: () => void;
  /** Called with the chosen stage; the caller does the update. */
  onChoose: (stage: "Inactive" | "Well Wisher") => void;
}

/**
 * The single "move out of calling" action. Inactive and Well Wisher work the same way
 * (removed from the caller and from calling lists, kept in the Inactive section);
 * only the label differs, so it is one action with a choice instead of two menu items.
 */
export default function MoveOutOfCallingModal({ isOpen, personName, onClose, onChoose }: Props) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Move out of calling" maxWidth="sm">
      <div className="space-y-2.5 text-xs">
        <p className="text-stone-600">
          <strong>{personName}</strong> will be removed from their caller and from calling lists. They stay in
          the <strong>Inactive / Well Wishers</strong> section and can be made active again any time.
        </p>
        <button
          type="button"
          onClick={() => onChoose("Inactive")}
          className="w-full p-2.5 rounded-xl border border-stone-300 hover:bg-stone-50 flex items-center gap-2.5 text-left"
        >
          <Moon className="w-4 h-4 text-stone-600 shrink-0" />
          <span>
            <strong className="block text-stone-800">Inactive</strong>
            <span className="text-stone-500">Not interested / do not call any more</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChoose("Well Wisher")}
          className="w-full p-2.5 rounded-xl border border-violet-200 hover:bg-violet-50 flex items-center gap-2.5 text-left"
        >
          <HeartHandshake className="w-4 h-4 text-violet-600 shrink-0" />
          <span>
            <strong className="block text-violet-900">Well Wisher</strong>
            <span className="text-stone-500">Supports us, but not for regular calling</span>
          </span>
        </button>
      </div>
    </Modal>
  );
}
