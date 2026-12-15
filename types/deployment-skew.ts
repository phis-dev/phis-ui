/**
 * What a Site's Server Action answers a page of another build with, in place of what it renders
 * (`isPhiRequestOfAnotherBuild`, `reloadOnPhiDeploymentSkew`): nothing that names a Client module, so the
 * page loads none of the answering build's chunks, and the page is loaded again.
 */
export type PhiDeploymentSkew = { skew: true };
