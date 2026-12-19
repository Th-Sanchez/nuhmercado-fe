export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type ListsStackParamList = {
  ListsHome: undefined;
  ListDetail: { listId: string; listName: string };
  OptimizeList: { listId: string; listName: string };
};

export type RootTabParamList = {
  Lists: undefined;
  Scan: undefined;
  History: undefined;
  Profile: undefined;
};
