import type { UserProps } from '@nuxt/ui'
import { contactInitials } from './contactInitials'

export function withBlogAuthorAvatar(author: UserProps): UserProps {
  if (author.avatar?.src || !author.name?.trim()) {
    return author
  }

  return {
    ...author,
    avatar: {
      ...author.avatar,
      'text': author.avatar?.text || contactInitials(author.name),
      'aria-hidden': true,
    },
  }
}
