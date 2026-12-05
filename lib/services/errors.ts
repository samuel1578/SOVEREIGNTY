/** An error whose message was written for the person reading it. `result()` shows these and hides every other error. */
export class UserError extends Error{
  /** `code` 'conflict': the item changed since it was loaded (RT409); the screen offers a reload instead of a retry. */
  constructor(message:string,readonly fields?:Record<string,string>,readonly code?:'conflict'){super(message);this.name='UserError'}
}
/** A refusal that names the fields the caller may not change. The screens put the code into plain words. */
export const forbidden=(fields:readonly string[],why='Only the owner can change this.')=>new UserError('forbidden',Object.fromEntries(fields.map(f=>[f,why])))
