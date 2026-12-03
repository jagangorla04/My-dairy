import { DeliverySessionBoard } from '../components/deliveries/DeliverySessionBoard';

export function EveningDeliveryPage() {
  return (
    <DeliverySessionBoard
      session="evening"
      title="Evening Delivery"
      subtitle="Tap Deliver or adjust liters for today's evening milk route."
    />
  );
}
