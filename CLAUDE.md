<!-- model-routing:start -->
## Model routing
- Main session runs on Sonnet. Answer short questions and make one-line edits yourself.
- Lookups and reading files go to Explore. Running a command or reformatting text goes to scout; any code change goes to worker. Multi-source web or document research goes to researcher. Design questions and bugs still unexplained after one attempt go to thinker.
- Questions about concurrency, data loss, security or production failures go to thinker on the first attempt.
- Never escalate because of a missing tool, a missing file, a network or auth error, or an HTTP 429 or 5xx. Report it instead.
- If I name a model, agent or effort, use exactly that.
- At the start of each task, print one line: `Routing: <who does what>`.
<!-- model-routing:end -->
