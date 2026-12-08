import { expect, it } from 'vitest'
import { contactInitials } from '../app/utils/contactInitials'

it.each([
  ['Dr. Hubert Warsitz', 'HW'],
  ['Prof. Dr. med. Anna Maria Müller', 'AM'],
  ['Dr.-Ing. Özlem von der Heide', 'ÖH'],
  ['Hans-Peter Schütz', 'HS'],
  ['H. Warsitz', 'HW'],
  ['  Ada  ', 'A'],
  ['', ''],
])('derives initials for %s', (name, initials) => {
  expect(contactInitials(name)).toBe(initials)
})
