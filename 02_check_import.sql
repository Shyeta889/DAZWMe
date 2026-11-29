-- Run after importing all 16 sample CSVs. Expected: ZERO rows.
-- This validates current data; it does not install runtime enforcement.
select 'Missing/wrong conversation subtype' as issue, c.conversation_id::text as record_id
from public.conversation c
left join public.direct_conversation d using (conversation_id)
left join public.group_conversation g using (conversation_id)
where (c.conversation_type='direct' and (d.conversation_id is null or g.conversation_id is not null))
   or (c.conversation_type='group' and (g.conversation_id is null or d.conversation_id is not null))
union all
select 'Wrong conversation member count',c.conversation_id::text
from public.conversation c
left join public.conversation_participant p using (conversation_id)
group by c.conversation_id,c.conversation_type
having (c.conversation_type='direct' and count(p.user_id)<>2)
    or (c.conversation_type='group' and count(p.user_id) not between 3 and 5)
union all
select 'Friendship does not match an accepted request',f.f_request_id::text
from public.friendship f join public.friend_request r using(f_request_id)
where r.f_request_status <> 'accepted'
   or f.user_id <> least(r.sender_id,r.recipient_id)
   or f.friend_id <> greatest(r.sender_id,r.recipient_id);

-- Expected sample row counts:
select 'app_user' as table_name,count(*) as actual_rows,6 as expected_rows from public.app_user
union all select 'hobby_category',count(*),3 from public.hobby_category
union all select 'hobby',count(*),6 from public.hobby
union all select 'user_profile',count(*),6 from public.user_profile
union all select 'user_availability',count(*),6 from public.user_availability
union all select 'user_hobby',count(*),12 from public.user_hobby
union all select 'notification',count(*),6 from public.notification
union all select 'friend_request',count(*),4 from public.friend_request
union all select 'friendship',count(*),2 from public.friendship
union all select 'user_block',count(*),1 from public.user_block
union all select 'conversation',count(*),4 from public.conversation
union all select 'conversation_participant',count(*),12 from public.conversation_participant
union all select 'message',count(*),8 from public.message
union all select 'direct_conversation',count(*),2 from public.direct_conversation
union all select 'group_conversation',count(*),2 from public.group_conversation
union all select 'message_attachment',count(*),3 from public.message_attachment
order by table_name;
