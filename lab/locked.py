import fcntl,os,sys
with open('/tmp/blood-apps-comparison.lock','a') as lock:
    fcntl.flock(lock,fcntl.LOCK_EX)
    os.set_inheritable(lock.fileno(),True)
    os.execvp(sys.argv[1],sys.argv[1:])
