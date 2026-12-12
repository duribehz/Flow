export const SHIPMENT_STATUSES = ["dispatched", "delivered", "cancelled"] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

/**
 * What the warehouse sent a branch for a submitted replenishment request. It is created when
 * the request is submitted and delivered when the branch completes its receipt.
 */
export type ShipmentDetail = {
  id: string;
  shipmentNumber: string;
  branch: { id: string; name: string };
  replenishmentRequestId: string;
  status: ShipmentStatus;
  preparedBy: { id: string; userName: string };
  dispatchedBy: { id: string; userName: string } | null;
  preparedAt: Date;
  dispatchedAt: Date | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
  items: ShipmentItem[];
};

export type ShipmentItem = {
  id: string;
  replenishmentRequestItemId: string;
  supply: { id: string; sku: string; name: string };
  usagePurposeId: string;
  usagePurposeName: string;
  plannedQuantity: number;
  shippedQuantity: number;
  createdAt: Date;
};
