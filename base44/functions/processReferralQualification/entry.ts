// This operation may only run inside verified provider event handlers.
Deno.serve(() => Response.json({ error: 'Internal provider operation' }, { status: 403 }));
