package admin

import (
	"net/http"
	"time"
)

// Issue는 수집에 문제가 있는 지표 하나다(specification/40.api 5.12, Issue #115).
// 오류 메시지는 주지 않는다. 화면이 error_code의 뜻을 보여 준다.
type Issue struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Source     string `json:"source"`
	SourceName string `json:"source_name"`
	// Failed는 마지막 수집이 오류, NoValue는 관측값이 하나도 없다는 뜻이다. 둘 다 참일 수 있다.
	Failed    bool    `json:"failed"`
	NoValue   bool    `json:"no_value"`
	ErrorCode *string `json:"error_code"`
	Since     *string `json:"since"`
}

// IssueList는 GET /api/admin/issues의 응답이다.
type IssueList struct {
	Issues []Issue `json:"issues"`
}

func (s *server) issues(w http.ResponseWriter, r *http.Request) {
	list, err := s.Store.Issues(r.Context())
	if err != nil {
		serverError(w, r, err)
		return
	}
	out := IssueList{Issues: make([]Issue, 0, len(list))}
	for _, x := range list {
		i := Issue{ID: x.ID, Name: x.Name, Source: x.Source, SourceName: x.SourceName,
			Failed: x.Failed, NoValue: x.NoValue, ErrorCode: x.ErrorCode}
		if x.Since != nil {
			v := x.Since.In(s.Loc).Format(time.RFC3339)
			i.Since = &v
		}
		out.Issues = append(out.Issues, i)
	}
	write(w, http.StatusOK, out)
}
