// Stands in for whether there is an application, where Orca asks that to know what its command is called. One that is not packaged it takes
// for a copy somebody works on Orca with, whose command is `orca-dev`, and says so to every agent. Here it is `orca`, as without any.
export * from '../../../refs/orca/src/shared/app-lifecycle/app-environment'

export const hasAppEnvironment = (): boolean => false
