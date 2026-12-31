import { useNavigation, useRoute, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { DayKey, ID, Session } from './domain/types';

export type Tabs = { Today: undefined; Calendar: undefined; Products: undefined; Customers: undefined; Cash: undefined };
export type Routes = {
  Tabs: NavigatorScreenParams<Tabs> | undefined;
  Rentals: undefined;
  Product: { id: ID };
  ProductForm: { id?: ID } | undefined;
  Customer: { id: ID };
  CustomerForm: { id?: ID } | undefined;
  Rental: { id: ID };
  RentalForm: { id?: ID; productId?: ID; customerId?: ID; pickup?: DayKey } | undefined;
  ReturnForm: { id: ID };
  Signature: { id: ID; of?: 'job' };
  AppointmentForm: { id?: ID; date?: DayKey; rentalId?: ID; customerId?: ID } | undefined;
  EntryForm: { id?: ID } | undefined;
  Job: { id: ID };
  JobForm: { id?: ID; date?: DayKey; customerId?: ID; resourceId?: ID; session?: Session; time?: string; staffId?: ID; type?: string; copyOf?: ID } | undefined;
  Services: undefined;
  Scan: undefined;
  Settings: undefined;
  PanelPick: undefined;
  Staff: undefined;
};
export const useNav = () => useNavigation<NativeStackNavigationProp<Routes>>();
export const useParams = <K extends keyof Routes>() => useRoute().params as Routes[K];
