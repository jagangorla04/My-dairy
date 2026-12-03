import { DeliverySessionBoard } from '../components/deliveries/DeliverySessionBoard';

export function MorningDeliveryPage() {
  return (
    <DeliverySessionBoard
      session="morning"
      title="Morning Delivery"
      subtitle="Tap Deliver or adjust liters for today's morning milk route."
    />
  );
}
