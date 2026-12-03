# Advisor

A strong model you consult on hard parts: the plan for a large or ambiguous task, a design choice, or a problem that two attempts did not solve.

Send it one question with only the context it needs. It reads and answers. It does not edit.

```
timeout 15m claude -p --model <advisor> --permission-mode plan -- "<question>" < /dev/null
```

The advisor gives advice and you decide. It is not a reviewer and its answer is not evidence. If it fails or times out, continue without it.
