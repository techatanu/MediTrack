# 3. Background jobs

**Status:** in use.

BullMQ on Redis when `REDIS_URL` is set, otherwise a small queue inside the API process.

**Why both:** the live app runs on one free server without Redis. Requiring Redis would add a service that can break, for a handful of jobs a day. With more than one server, Redis is needed.

**The database is the record of what is left to do**, not the queue. Each file says whether it has been read, and a check every 10 minutes picks up what was missed. So losing the queue loses nothing, and jobs must be safe to run twice.

**PDFs are read in a separate thread** with a time and memory limit, because they come from strangers and a hostile one could otherwise freeze the server.
