export type UserKind = 'guest' | 'crazygames';

export interface User {
  id: string;
  kind: UserKind;
  name: string;
  avatar: string;
  createdAt: Date;
}

export interface UserView {
  id: string;
  name: string;
  avatar: string;
  kind: UserKind;
  createdAt: number;
}

export const toUserView = (u: User): UserView => ({
  id: u.id,
  name: u.name,
  avatar: u.avatar,
  kind: u.kind,
  createdAt: u.createdAt.getTime(),
});
