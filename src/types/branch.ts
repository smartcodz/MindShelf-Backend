// What the public sees. No isActive, no timestamps.
export interface Branch {
  id: number;
  name: string;
  addressLine: string;
  city: string;
  state: string;
  phone: string; // +234XXXXXXXXXX
  email: string | null;
  openingHours: string;
}

// What the admin sees: the public fields plus whether customers can see the branch.
export interface AdminBranch extends Branch {
  isActive: boolean;
}
